import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { listTheses, updateThesisStep } from "../../index";
import { corporateActionsTable, securitiesTable } from "../../schema";
import {
  createPortfolioAccount,
  listPortfolioPositions,
  listPortfolioTransactions,
  recordPortfolioTransaction,
} from "../workflows/portfolio-ledger-store";
import { listDecisionSnapshotsByUser } from "./decision-snapshot-store";
import { listHypothesisStatusEventsByThesisIds } from "./hypothesis-events-store";

async function expectDbTriggerRejection(promise: Promise<unknown>, pattern: RegExp) {
  let caught: unknown = null;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  expect(caught).not.toBeNull();
  const msg =
    caught instanceof Error && caught.cause instanceof Error
      ? caught.cause.message
      : String(caught);
  expect(msg).toMatch(pattern);
}

describe("S0/S3 Database Immutability Triggers, Snapshot Locking & Hypothesis Event Log", () => {
  let db: KanonDb;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb();
    db = mem.db;
    close = mem.close;
  });

  afterAll(async () => {
    await close();
  });

  it("locks immutable decision_snapshots on buy, enforces thesis access/ticker match, and blocks UPDATE/DELETE via DB trigger", async () => {
    const theses = await listTheses(db);
    const nvda = theses.find((t) => t.ticker === "NVDA");
    expect(nvda).toBeDefined();
    if (!nvda) return;

    const today = new Date().toISOString().slice(0, 10);
    const liveBuy = {
      thesisId: nvda.id,
      ticker: "NVDA",
      action: "buy" as const,
      quantity: 10,
      price: 130,
      tradeDate: today,
      noLeverageConfirmed: true,
    };
    const foreignAcct = await createPortfolioAccount(db, {
      userId: "user-outsider-s3",
      name: "外部账户",
      initialCash: 50_000,
      noLeverageConfirmed: true,
    });
    // Cross-tenant thesisId must be rejected with 404 THESIS_NOT_FOUND (Q5-13)
    await expect(
      recordPortfolioTransaction(db, {
        userId: "user-outsider-s3",
        accountId: foreignAcct.id,
        ...liveBuy,
      }),
    ).rejects.toMatchObject({ code: "THESIS_NOT_FOUND", status: 404 });

    const acct = await createPortfolioAccount(db, {
      userId: DEFAULT_WORKSPACE_USER_ID,
      name: "S3 归因账户",
    });
    const common = { ...liveBuy, userId: DEFAULT_WORKSPACE_USER_ID, accountId: acct.id };
    await recordPortfolioTransaction(db, {
      ...common,
      thesisId: null,
      ticker: "CASH",
      action: "deposit",
      quantity: 50000,
      price: 1,
    });

    // Wrong ticker vs thesisId must be rejected (Q5-13)
    await expect(
      recordPortfolioTransaction(db, { ...common, ticker: "AAPL" }),
    ).rejects.toMatchObject({ code: "THESIS_TICKER_MISMATCH" });

    // Backdated buy before the dated deposit must trigger CASH_PATH_NEGATIVE (S0)
    await expect(
      recordPortfolioTransaction(db, { ...common, tradeDate: "2020-01-01" }),
    ).rejects.toMatchObject({ code: "CASH_PATH_NEGATIVE" });

    // Valid buy locks immutable decision snapshot
    const buy = await recordPortfolioTransaction(db, common);
    expect(buy.snapshotHash).toMatch(/^[a-f0-9]{16}$/);

    const snaps = await listDecisionSnapshotsByUser(db, DEFAULT_WORKSPACE_USER_ID);
    expect(snaps.find((s) => s.transactionId === buy.transactionId)).toMatchObject({
      decisionFrozenAt: expect.any(Date),
      isBackfilled: false,
    });

    // Immutability trigger blocks UPDATE and DELETE on decision_snapshots
    await expectDbTriggerRejection(
      db.execute(
        sql`UPDATE decision_snapshots SET snapshot_hash = 'tampered' WHERE transaction_id = ${buy.transactionId}`,
      ),
      /immutable/i,
    );
    await expectDbTriggerRejection(
      db.execute(sql`DELETE FROM decision_snapshots WHERE transaction_id = ${buy.transactionId}`),
      /immutable/i,
    );
  });

  it("replays historical and batch buys without freezing a present-day decision", async () => {
    const [thesis] = await listTheses(db);
    if (!thesis) throw new Error("Expected seeded thesis");
    const userId = DEFAULT_WORKSPACE_USER_ID;
    const account = await createPortfolioAccount(db, { userId, name: "Backfill" });
    const enteredAt = new Date("2025-02-10T23:59:59Z");
    const common = { accountId: account.id, userId, noLeverageConfirmed: true, enteredAt };
    await recordPortfolioTransaction(db, {
      ...common,
      ticker: "CASH",
      action: "deposit",
      quantity: 100,
      price: 1,
      tradeDate: "2025-01-30",
    });
    const buy = {
      ...common,
      thesisId: thesis.id,
      ticker: thesis.ticker,
      action: "buy" as const,
      quantity: 1,
      price: 10,
    };
    const historical = await recordPortfolioTransaction(db, { ...buy, tradeDate: "2025-02-02" });
    const batch = await recordPortfolioTransaction(db, {
      ...buy,
      tradeDate: "2025-02-10",
      importBatchId: "batch",
    });
    expect(historical).toMatchObject({ backfilled: true, snapshotHash: null, cashBalance: 90 });
    expect(batch).toMatchObject({ backfilled: true, snapshotHash: null, cashBalance: 80 });
    const [position] = await listPortfolioPositions(db, account.id);
    expect(position).toMatchObject({ shares: 2, totalCost: 20 });
    expect(batch.cashBalance + (position?.totalCost ?? 0)).toBe(100);
    const rows = await listPortfolioTransactions(db, account.id);
    expect(rows.find((r) => r.id === historical.transactionId)).toMatchObject({
      enteredAt,
      importBatchId: null,
    });
    expect(rows.find((r) => r.id === batch.transactionId)).toMatchObject({
      enteredAt,
      importBatchId: "batch",
    });
    const snapshots = await listDecisionSnapshotsByUser(db, userId);
    expect(snapshots.filter((s) => s.accountId === account.id)).toHaveLength(0);
    const live = await recordPortfolioTransaction(db, { ...buy, tradeDate: "2025-02-03" });
    expect(live.backfilled).toBe(false);
    expect(
      (await listDecisionSnapshotsByUser(db, userId)).find(
        (s) => s.transactionId === live.transactionId,
      ),
    ).toMatchObject({ decisionFrozenAt: enteredAt, isBackfilled: false });
  });

  it("replays corporate_actions 10:1 split on post-split sell and logs append-only hypothesis_status_events", async () => {
    const theses = await listTheses(db);
    const mu = theses.find((t) => t.ticker === "MU");
    expect(mu).toBeDefined();
    if (!mu) return;

    await db
      .insert(securitiesTable)
      .values({ id: "sec-split-test", ticker: "SPLT", name: "Split Corp", currency: "USD" })
      .onConflictDoNothing();
    await db
      .insert(corporateActionsTable)
      .values({
        id: "ca-splt-10",
        securityId: "sec-split-test",
        exDate: "2026-06-10",
        kind: "split",
        ratio: 10,
      })
      .onConflictDoNothing();

    const acct = await createPortfolioAccount(db, {
      userId: "user-split-test",
      name: "拆股重放账户",
      initialCash: 0,
      noLeverageConfirmed: true,
    });
    await recordPortfolioTransaction(db, {
      userId: "user-split-test",
      accountId: acct.id,
      ticker: "CASH",
      action: "deposit",
      quantity: 20_000,
      price: 1,
      tradeDate: "2026-01-01",
      noLeverageConfirmed: true,
    });
    await recordPortfolioTransaction(db, {
      userId: "user-split-test",
      accountId: acct.id,
      ticker: "SPLT",
      action: "buy",
      quantity: 5,
      price: 1000,
      tradeDate: "2026-02-01",
      noLeverageConfirmed: true,
    });
    const sell = await recordPortfolioTransaction(db, {
      userId: "user-split-test",
      accountId: acct.id,
      ticker: "SPLT",
      action: "sell",
      quantity: 30,
      price: 120,
      tradeDate: "2026-06-20",
      noLeverageConfirmed: true,
    });
    expect(sell.realizedPnl).toBe(600);

    const nextHyps = mu.hypotheses.map((h, i) =>
      i === 0 ? { ...h, status: "invalidated" as const } : h,
    );
    await updateThesisStep(db, mu.id, { step: "hypotheses", hypotheses: nextHyps });
    const events = await listHypothesisStatusEventsByThesisIds(db, [mu.id]);
    expect(events.some((e) => e.toStatus === "invalidated" && e.source === "step_edit")).toBe(true);
    await expectDbTriggerRejection(
      db.execute(
        sql`UPDATE hypothesis_status_events SET to_status = 'validated' WHERE thesis_id = ${mu.id}`,
      ),
      /append-only/i,
    );
  });
});
