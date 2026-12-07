import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID } from "../../../contracts/auth-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { hypothesesTable, thesesTable } from "../../schema";
import { upsertSecSnapshot } from "../discipline-mutations";
import { evaluateAlertRules, upsertAlertRule } from "../workflows/alert-evaluator-store";
import { listInboxItems } from "../workflows/inbox-and-forecasts-store";
import {
  createPortfolioAccount,
  recordPortfolioTransaction,
} from "../workflows/portfolio-ledger-store";

const USER = DEFAULT_WORKSPACE_USER_ID;
const DAY_1 = new Date("2027-02-15T12:00:00Z");
const DAY_1_LATER = new Date("2027-02-15T20:00:00Z");
const DAY_2 = new Date("2027-02-16T12:00:00Z");
const ADVICE_RE = /建议|买入|卖出|加仓|减仓|清仓|止损/;

describe("WP3 discipline rules through the cron tick evaluator", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let thesis: typeof thesesTable.$inferSelect;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb();
    db = mem.db;
    close = mem.close;
    const [row] = await db
      .select()
      .from(thesesTable)
      .where(eq(thesesTable.userId, USER))
      .orderBy(asc(thesesTable.indexOrder))
      .limit(1);
    if (!row) throw new Error("seed has no thesis");
    thesis = row;

    // irr_ladder_entry: a $1 last price sits inside every Step 4 hurdle rung.
    await db.update(thesesTable).set({ currentPrice: 1 }).where(eq(thesesTable.id, thesis.id));
    // kpi_falsified: Step 2 machine rule demands ≥ 99% gross margin; SEC data shows 40%.
    const [hyp] = await db
      .select()
      .from(hypothesesTable)
      .where(eq(hypothesesTable.thesisId, thesis.id))
      .orderBy(asc(hypothesesTable.sortOrder))
      .limit(1);
    if (!hyp) throw new Error("seed thesis has no hypothesis");
    await db
      .update(hypothesesTable)
      .set({ kpiRule: { metricKey: "grossMarginPct", operator: ">=", targetValue: 99 } })
      .where(eq(hypothesesTable.id, hyp.id));
    // review_overdue: 10-Q filed 2027-01-20, nothing reviewed since (seed reviews predate it).
    await upsertSecSnapshot(db, {
      ticker: thesis.ticker,
      cik: "0000000001",
      entityName: thesis.companyName,
      source: "cached-seed",
      fetchedAt: "2027-01-21T00:00:00Z",
      filings: [
        {
          form: "10-Q",
          filingDate: "2027-01-20",
          reportDate: "2026-12-31",
          accessionNumber: "0000000001-27-000001",
          documentUrl: "https://www.sec.gov/Archives/edgar/data/1/q.htm",
          description: "Quarterly report",
        },
      ],
      facts: [],
      annuals: [],
      quarterlies: [
        {
          periodLabel: "Q4 2026",
          endDate: "2026-12-31",
          revenue: 100,
          grossProfit: 40,
          grossMarginPct: 40,
          operatingIncome: null,
          netIncome: null,
          freeCashFlow: null,
          dilutedEps: null,
          revenueYoYPct: null,
          grossMarginYoYBps: null,
        },
      ],
    });
    // position_limit_breach: $5,000 of the name against $5,000 cash → 50% NAV vs the thesis cap.
    const account = await createPortfolioAccount(db, {
      userId: USER,
      name: "WP3",
      initialCash: 10_000,
    });
    await recordPortfolioTransaction(db, {
      accountId: account.id,
      userId: USER,
      thesisId: thesis.id,
      ticker: thesis.ticker,
      action: "buy",
      quantity: 50,
      price: 100,
      tradeDate: "2026-12-01",
      noLeverageConfirmed: true,
    });

    for (const kind of ["irr_ladder_entry", "kpi_falsified", "review_overdue"] as const) {
      await upsertAlertRule(db, { userId: USER, thesisId: thesis.id, kind, configJson: {} });
    }
    // Global rule (thesis_id NULL): fans out over every active thesis; only the held name breaches.
    await upsertAlertRule(db, { userId: USER, kind: "position_limit_breach", configJson: {} });
  });

  afterAll(async () => {
    await close();
  });

  const disciplineItems = async () =>
    (await listInboxItems(db, USER, 200)).filter((i) =>
      ["irr_ladder_entry", "kpi_falsified", "position_limit_breach", "review_overdue"].includes(
        i.kind,
      ),
    );

  it("fires each rule once with fact-only copy", async () => {
    const summary = await evaluateAlertRules(db, DAY_1);
    expect(summary.completed).toBe(true);
    expect(summary.triggeredCount).toBe(4);
    const items = await disciplineItems();
    expect(items.map((i) => i.kind).sort()).toEqual([
      "irr_ladder_entry",
      "kpi_falsified",
      "position_limit_breach",
      "review_overdue",
    ]);
    for (const item of items) {
      expect(item.thesisId).toBe(thesis.id);
      expect(`${item.title}\n${item.body}`).not.toMatch(ADVICE_RE);
    }
    const byKind = new Map(items.map((i) => [i.kind, i]));
    expect(byKind.get("irr_ladder_entry")?.title).toBe(`${thesis.ticker} 价格进入 25% IRR 区间`);
    expect(byKind.get("position_limit_breach")?.title).toBe(
      `${thesis.ticker} 仓位 50% 超过上限 ${thesis.targetMaxWeightPct}%`,
    );
    expect(byKind.get("review_overdue")?.body).toBe(
      "10-Q 于 2027-01-20 发布，已过 26 天，此后尚无季度复盘。",
    );
    expect(byKind.get("kpi_falsified")?.body).toContain("判定为「削弱」");
  });

  it("never fires the same rule twice on the same day, nor again while the state persists", async () => {
    expect((await evaluateAlertRules(db, DAY_1_LATER)).triggeredCount).toBe(0);
    expect((await evaluateAlertRules(db, DAY_2)).triggeredCount).toBe(0);
    expect(await disciplineItems()).toHaveLength(4);
  });
});
