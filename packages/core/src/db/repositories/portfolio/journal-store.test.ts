import { asc, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { KANON_JOURNAL_BACKFILL_SQL } from "../../migrations/v6/0056-general-ledger";
import { journalPostingsTable, lotsTable, portfolioAccountsTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import {
  createPortfolioAccount,
  recordPortfolioTransaction,
  reversePortfolioTransaction,
} from "../workflows/portfolio-ledger-store";
import { getAccountTrialBalance, syncAccountJournal } from "./journal-store";

describe("general ledger", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;
  let accountId: string;

  const asA = <T>(fn: (tx: KanonDb) => Promise<T>) => withTenantContext(db, userA, fn);
  const postings = () =>
    asA((tx) => tx.select().from(journalPostingsTable).orderBy(asc(journalPostingsTable.postedAt)));
  const trade = (
    action: "buy" | "sell" | "dividend",
    quantity: number,
    price: number,
    tradeDate: string,
  ) =>
    asA((tx) =>
      recordPortfolioTransaction(tx, {
        accountId,
        userId: userA,
        ticker: "NVDA",
        action,
        quantity,
        price,
        fees: 1,
        tradeDate,
        noLeverageConfirmed: true,
        note: "",
      }),
    );
  const trialBalance = () =>
    asA(async (tx) => {
      const [acct] = await tx.select().from(portfolioAccountsTable);
      const lots = await tx.select().from(lotsTable);
      return getAccountTrialBalance(tx, {
        accountId,
        userId: userA,
        cashBalance: acct?.cashBalance ?? Number.NaN,
        positionsCost: lots.reduce((s, l) => s + l.remainingQty * l.costBasisPerShare, 0),
      });
    });

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    const register = (phone: string) =>
      withSystemContext(db, "auth_bootstrap", (tx) =>
        registerUser(tx, {
          phone,
          password: "Password123!",
          confirmPassword: "Password123!",
          displayName: phone.slice(-4),
          seedStarterWorkspace: false,
        }),
      );
    userA = (await register("+8613800008001")).user.id;
    userB = (await register("+8613800008002")).user.id;
    const account = await asA((tx) =>
      createPortfolioAccount(tx, { userId: userA, name: "主账户", initialCash: 10_000 }),
    );
    accountId = account.id;
  });

  afterAll(async () => {
    await close();
  });

  it("ties the books to cash and lots after buys, sells and dividends", async () => {
    await trade("buy", 10, 100, "2026-02-02");
    await trade("buy", 10, 120, "2026-02-09");
    await trade("dividend", 1, 15, "2026-03-02");
    await trade("sell", 12, 150, "2026-03-09");
    const tb = await trialBalance();
    expect(tb).toMatchObject({
      balanced: true,
      capital: 10_000,
      dividendIncome: 15,
      cashDifference: 0,
      costDifference: 0,
    });
    expect(tb.cash + tb.securitiesAtCost).toBeCloseTo(
      tb.capital + tb.realizedPnl + tb.dividendIncome - tb.fees,
      2,
    );
  });

  it("books a back-dated trade's effect on an earlier gain as an adjustment", async () => {
    const before = await postings();
    await trade("buy", 5, 80, "2026-01-05");
    const added = (await postings()).filter((p) => !before.some((b) => b.id === p.id));
    expect(new Set(added.map((p) => p.entryKind))).toEqual(new Set(["original", "adjustment"]));
    expect((await trialBalance()).balanced).toBe(true);
  });

  it("nets a reversed trade to zero and stays idempotent", async () => {
    const { transactionId } = await trade("buy", 1, 50, "2026-04-01");
    await asA((tx) => reversePortfolioTransaction(tx, { accountId, userId: userA, transactionId }));
    expect((await trialBalance()).balanced).toBe(true);
    expect(await asA((tx) => syncAccountJournal(tx, { accountId, userId: userA }))).toBe(0);
  });

  it("rejects unbalanced entries at commit and any later edit", async () => {
    const [sample] = await postings();
    if (!sample) throw new Error("Missing posting");
    await expect(
      asA(async (tx) => {
        await tx
          .insert(journalPostingsTable)
          .values({ ...sample, id: "jp_bad", entryId: "je_bad", amount: "5.000000" });
      }),
    ).rejects.toThrow();
    await withSystemContext(db, "auth_bootstrap", async (tx) => {
      await tx.execute(sql`UPDATE journal_postings SET amount = 1 WHERE id = ${sample.id}`);
      await tx.execute(sql`DELETE FROM journal_postings WHERE id = ${sample.id}`);
    });
    expect((await postings()).find((p) => p.id === sample.id)).toEqual(sample);
  });

  it("rejects impossible quantities in the database itself", async () => {
    for (const quantity of [sql`0`, sql`'NaN'::float8`, sql`'Infinity'::float8`]) {
      await expect(
        asA(async (tx) => {
          await tx.execute(sql`INSERT INTO transactions (id, account_id, user_id, ticker, action, quantity, price, trade_date)
            VALUES ('tx_bad', ${accountId}, ${userA}, 'NVDA', 'buy', ${quantity}, 1, '2026-01-01')`);
        }),
      ).rejects.toThrow();
    }
  });

  it("hides the journal from other tenants and refuses cross-tenant postings", async () => {
    const [sample] = await postings();
    if (!sample) throw new Error("Missing posting");
    const asB = <T>(fn: (tx: KanonDb) => Promise<T>) => withTenantContext(db, userB, fn);
    expect(await asB((tx) => tx.select().from(journalPostingsTable))).toHaveLength(0);
    await expect(
      asB(async (tx) => {
        await tx.insert(journalPostingsTable).values({ ...sample, id: "jp_x" });
      }),
    ).rejects.toThrow();
  });
});

it("backfills history in SQL to the same amounts the application posts", async () => {
  const { db, close } = await createMemoryKanonDb();
  try {
    const userId = "user_backfill";
    const { id: accountId } = await createPortfolioAccount(db, {
      userId,
      name: "历史账户",
      initialCash: 5_000,
    });
    const trade = { accountId, userId, ticker: "MU", fees: 0.35, noLeverageConfirmed: true };
    await recordPortfolioTransaction(db, {
      ...trade,
      action: "buy",
      quantity: 7,
      price: 91.337,
      tradeDate: "2026-02-02",
    });
    const sold = await recordPortfolioTransaction(db, {
      ...trade,
      action: "sell",
      quantity: 3,
      price: 101.119,
      tradeDate: "2026-03-02",
    });
    await reversePortfolioTransaction(db, { accountId, userId, transactionId: sold.transactionId });
    await db.execute(sql`ALTER TABLE journal_postings DISABLE TRIGGER USER`);
    await db.delete(journalPostingsTable);
    await db.execute(sql`ALTER TABLE journal_postings ENABLE TRIGGER USER`);
    await db.execute(sql.raw(KANON_JOURNAL_BACKFILL_SQL));
    expect(await db.select().from(journalPostingsTable)).not.toHaveLength(0);
    expect(await syncAccountJournal(db, { accountId, userId })).toBe(0);
  } finally {
    await close();
  }
});
