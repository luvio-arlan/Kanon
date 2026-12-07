import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BacktestConfig, StrategyLabResultSchema } from "../../../contracts/lab";
import { runStrategyLab } from "../../../math/backtest";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { backtestRunsTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import { upsertFinancialFacts } from "../warehouse/facts-pit-store";
import { upsertFiling } from "../warehouse/filings-store";
import { recordCorporateAction, upsertPriceBars } from "../warehouse/price-bars-store";
import { upsertSecurity } from "../warehouse/securities-and-fx-store";
import { loadBacktestMarket } from "./backtest-market-loader";
import {
  getBacktestRun,
  insertBacktestRun,
  listBacktestRuns,
  listExperimentTrialSharpes,
  newExperimentId,
} from "./backtest-runs-store";

const BAND_CONFIG: BacktestConfig = {
  ticker: "LABX",
  startDate: "2022-01-01",
  endDate: "2023-12-31",
  initialCapital: 100_000,
  commissionBps: 5,
  slippageBps: 5,
  reinvestDividends: true,
  riskFreeRatePct: 0,
  strategy: {
    kind: "valuation_band",
    metric: "pe",
    cheap: 15,
    rich: 25,
    maxWeightPct: 100,
    minWeightPct: 0,
  },
};

function tradingDays(from: string, count: number): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  while (out.length < count) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

async function seedWarehouse(db: KanonDb) {
  await withSystemContext(db, "on_demand_sync", async (tx) => {
    const sec = await upsertSecurity(tx, { ticker: "LABX", name: "Lab X" });
    const days = tradingDays("2022-01-03", 480);
    await upsertPriceBars(
      tx,
      days.map((barDate, i) => {
        const close = 100 + 25 * Math.sin(i / 30);
        return {
          securityId: sec.id,
          barDate,
          open: close,
          high: close,
          low: close,
          close,
          adjClose: close,
          source: "yahoo",
        };
      }),
    );
    await recordCorporateAction(tx, {
      id: "div:labx:1",
      securityId: sec.id,
      exDate: days[100] ?? "",
      kind: "dividend",
      amount: 0.5,
    });
    // Quarterly EPS of 1.25 → TTM 5, first visible after the 2021 10-K filed on 2022-02-15.
    const quarters = [
      ["2021-03-31", "2021-05-01"],
      ["2021-06-30", "2021-08-01"],
      ["2021-09-30", "2021-11-01"],
      ["2021-12-31", "2022-02-15"],
    ] as const;
    for (const [periodEnd, filedAt] of quarters) {
      const accession = `0000000000-${periodEnd}`;
      await upsertFiling(tx, {
        accession,
        securityId: sec.id,
        cik: "0000000001",
        form: "10-Q",
        filedAt,
        periodEnd,
        primaryDocUrl: "https://example.test/doc",
      });
      await upsertFinancialFacts(tx, [
        {
          id: `eps:${periodEnd}`,
          securityId: sec.id,
          accession,
          concept: "diluted_eps",
          xbrlTag: "EarningsPerShareDiluted",
          periodEnd,
          duration: "quarter",
          value: 1.25,
          filedAt,
        },
      ]);
    }
  });
}

describe("WP5 Strategy Lab persistence (backtest_runs)", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;

  const register = async (phone: string) =>
    (
      await withSystemContext(db, "auth_bootstrap", (tx) =>
        registerUser(tx, {
          phone,
          password: "Password123!",
          confirmPassword: "Password123!",
          displayName: phone,
          seedStarterWorkspace: false,
        }),
      )
    ).user.id;

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800005201");
    userB = await register("+8613800005202");
    await seedWarehouse(db);
  });

  afterAll(async () => {
    await close();
  });

  it("loads warehouse bars, dividends and PIT EPS snapshots for a tenant", async () => {
    const loaded = await withTenantContext(db, userA, (tx) =>
      loadBacktestMarket(tx, BAND_CONFIG, { withFundamentals: true }),
    );
    expect(loaded?.priceSource).toBe("yahoo");
    expect(loaded?.market.bars.length).toBeGreaterThan(400);
    expect(loaded?.market.dividends).toHaveLength(1);
    const lastSnapshot = loaded?.market.fundamentals.at(-1);
    expect(lastSnapshot).toEqual({ filedAt: "2022-02-15", epsTtm: 5, fcfPerShare: null });
    const earlier = loaded?.market.fundamentals.find((f) => f.filedAt === "2021-11-01");
    expect(earlier?.epsTtm).toBeNull();
  });

  it("persists runs per tenant and accumulates experiment trials", async () => {
    const loaded = await withTenantContext(db, userA, (tx) =>
      loadBacktestMarket(tx, BAND_CONFIG, { withFundamentals: true }),
    );
    if (!loaded) throw new Error("market missing");
    const experimentId = newExperimentId();
    const first = runStrategyLab({ config: BAND_CONFIG, market: loaded.market });
    if (!first.ok) throw new Error(first.reason);
    expect(StrategyLabResultSchema.safeParse(first.result).success).toBe(true);
    const saved = await withTenantContext(db, userA, (tx) =>
      insertBacktestRun(tx, {
        userId: userA,
        experimentId,
        config: BAND_CONFIG,
        result: first.result,
        priceSource: loaded.priceSource,
      }),
    );
    const prior = await withTenantContext(db, userA, (tx) =>
      listExperimentTrialSharpes(tx, userA, experimentId),
    );
    expect(prior).toHaveLength(first.result.honesty.runTrials);
    const second = runStrategyLab({
      config: BAND_CONFIG,
      market: loaded.market,
      priorTrialSharpes: prior,
    });
    if (!second.ok) throw new Error(second.reason);
    expect(second.result.honesty.experimentTrials).toBe(2 * first.result.honesty.runTrials);

    const own = await withTenantContext(db, userA, (tx) => getBacktestRun(tx, userA, saved.id));
    expect(own?.result.metrics).toEqual(first.result.metrics);
    const list = await withTenantContext(db, userA, (tx) => listBacktestRuns(tx, userA));
    expect(list.map((r) => r.id)).toEqual([saved.id]);

    const foreign = await withTenantContext(db, userB, (tx) => getBacktestRun(tx, userA, saved.id));
    expect(foreign).toBeNull();
    const raw = await withTenantContext(db, userB, (tx) =>
      tx.select().from(backtestRunsTable).where(eq(backtestRunsTable.id, saved.id)),
    );
    expect(raw).toHaveLength(0);
    const leaked = await withTenantContext(db, userB, (tx) =>
      listExperimentTrialSharpes(tx, userA, experimentId),
    );
    expect(leaked).toEqual([]);
  });
});
