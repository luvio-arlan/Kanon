import { describe, expect, it } from "vitest";
import { type BacktestConfig, BacktestConfigSchema } from "../../contracts/lab";
import { createMulberry32, sampleStandardNormal } from "../simulation/prng";
import { runBacktestEngine } from "./engine";
import { runStrategyLab } from "./lab";
import { createStrategyRunner } from "./strategies";
import type { BacktestBar, BacktestCosts, BacktestMarketData } from "./types";

const NO_COSTS: BacktestCosts = { commissionBps: 0, slippageBps: 0, reinvestDividends: true };
const dates = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10),
  );
const bars = (closes: number[]): BacktestBar[] =>
  dates(closes.length).map((date, i) => ({ date, close: closes[i] ?? 0 }));
const market = (b: BacktestBar[], extra?: Partial<BacktestMarketData>): BacktestMarketData => ({
  bars: b,
  splits: [],
  dividends: [],
  fundamentals: [],
  ...extra,
});

function gbm(n: number, seed: number, drift = 0.0004, vol = 0.015): BacktestBar[] {
  const rng = createMulberry32(seed);
  let p = 100;
  return bars(
    Array.from({ length: n }, () => {
      p *= Math.exp(drift + vol * sampleStandardNormal(rng));
      return p;
    }),
  );
}

describe("engine golden: dca matches hand calculation", () => {
  it("buys contribution / (price × (1 + commission)) on each tick", () => {
    const strategy = createStrategyRunner(
      { kind: "dca", contribution: 100, everyDays: 2, initialInvestPct: 0 },
      0,
    );
    const run = runBacktestEngine({
      market: market(bars([10, 20, 10, 5])),
      strategy,
      initialCapital: 0,
      costs: { commissionBps: 10, slippageBps: 0, reinvestDividends: true },
    });
    const qty = 100 / (10 * 1.001);
    expect(run.finalShares).toBeCloseTo(2 * qty, 9);
    expect(run.finalCash).toBeCloseTo(0, 9);
    expect(run.days[3]?.nav).toBeCloseTo(2 * qty * 5, 9);
    expect(run.totals.contributions).toBe(200);
    expect(run.totals.commission).toBeCloseTo(2 * qty * 10 * 0.001, 9);
    expect(run.days[1]?.ret).toBeCloseTo(1, 9);
    expect(run.days[2]?.ret).toBeCloseTo((2 * qty * 10) / (qty * 20 + 100) - 1, 9);
  });

  it("slippage worsens fills on both sides and is reported separately", () => {
    const strategy = createStrategyRunner(
      { kind: "periodic_rebalance", targetWeightPct: 50, everyDays: 1 },
      1000,
    );
    const run = runBacktestEngine({
      market: market(bars([10, 12, 9])),
      strategy,
      initialCapital: 1000,
      costs: { commissionBps: 0, slippageBps: 20, reinvestDividends: true },
    });
    expect(run.totals.slippage).toBeGreaterThan(0);
    expect(run.totals.commission).toBe(0);
    expect(run.totals.trades).toBe(3);
  });
});

describe("engine: corporate actions", () => {
  it("as-traded prices with a 2:1 split equal split-adjusted prices without one", () => {
    const strategy = () =>
      createStrategyRunner(
        { kind: "periodic_rebalance", targetWeightPct: 70, everyDays: 3 },
        10_000,
      );
    const raw = [100, 104, 98, 51, 53, 50, 55];
    const adjusted = raw.map((p, i) => (i < 3 ? p / 2 : p));
    const b = bars(raw);
    const asTraded = runBacktestEngine({
      market: market(b, {
        splits: [{ exDate: b[3]?.date ?? "", ratio: 2 }],
        dividends: [{ exDate: b[5]?.date ?? "", amount: 0.5 }],
      }),
      strategy: strategy(),
      initialCapital: 10_000,
      costs: { commissionBps: 5, slippageBps: 5, reinvestDividends: true },
    });
    const adj = runBacktestEngine({
      market: market(bars(adjusted), { dividends: [{ exDate: b[5]?.date ?? "", amount: 0.5 }] }),
      strategy: strategy(),
      initialCapital: 10_000,
      costs: { commissionBps: 5, slippageBps: 5, reinvestDividends: true },
    });
    for (const [i, d] of asTraded.days.entries()) {
      expect(d.nav).toBeCloseTo(adj.days[i]?.nav ?? 0, 8);
    }
  });

  it("credits dividends on the ex-date and reinvests them only when asked", () => {
    const b = bars([10, 10, 10, 10]);
    const dividends = [{ exDate: b[2]?.date ?? "", amount: 1 }];
    const buyAll = () =>
      createStrategyRunner(
        { kind: "dca", contribution: 0, everyDays: 252, initialInvestPct: 100 },
        1000,
      );
    const drip = runBacktestEngine({
      market: market(b, { dividends }),
      strategy: buyAll(),
      initialCapital: 1000,
      costs: NO_COSTS,
    });
    const cash = runBacktestEngine({
      market: market(b, { dividends }),
      strategy: buyAll(),
      initialCapital: 1000,
      costs: { ...NO_COSTS, reinvestDividends: false },
    });
    expect(drip.finalShares).toBeCloseTo(110, 9);
    expect(cash.finalShares).toBeCloseTo(100, 9);
    expect(cash.finalCash).toBeCloseTo(100, 9);
    expect(drip.totals.dividends).toBeCloseTo(100, 9);
    expect(drip.days[2]?.ret).toBeCloseTo(0.1, 9);
  });
});

describe("engine: zero leverage, zero shorting", () => {
  it("never lets cash or shares go negative under random target weights", () => {
    const rng = createMulberry32(5150);
    const b = gbm(400, 7);
    const run = runBacktestEngine({
      market: market(b),
      strategy: {
        contribution: () => 0,
        decide: () => ({ type: "target_weight", weight: rng() * 3 - 1 }),
      },
      initialCapital: 50_000,
      costs: { commissionBps: 10, slippageBps: 10, reinvestDividends: true },
    });
    expect(run.finalCash).toBeGreaterThanOrEqual(-1e-6);
    expect(run.finalShares).toBeGreaterThanOrEqual(0);
    for (const d of run.days) expect(d.nav).toBeGreaterThan(0);
  });

  it("rejects any leverage, margin or short key and weights above 100%", () => {
    const base = {
      ticker: "MU",
      startDate: "2020-01-01",
      endDate: "2024-12-31",
      initialCapital: 100_000,
      commissionBps: 5,
      slippageBps: 5,
      reinvestDividends: true,
      riskFreeRatePct: 0,
      strategy: { kind: "periodic_rebalance", targetWeightPct: 60, everyDays: 21 },
    };
    expect(BacktestConfigSchema.safeParse(base).success).toBe(true);
    for (const key of ["leverage", "margin", "short", "borrow"]) {
      expect(BacktestConfigSchema.safeParse({ ...base, [key]: 2 }).success).toBe(false);
      const strategy = { ...base.strategy, [key]: 2 };
      expect(BacktestConfigSchema.safeParse({ ...base, strategy }).success).toBe(false);
    }
    const over = { ...base, strategy: { ...base.strategy, targetWeightPct: 150 } };
    expect(BacktestConfigSchema.safeParse(over).success).toBe(false);
  });
});

describe("thesis_rule: IRR ladder on a point-in-time target", () => {
  it("buys at the buy rung and exits at the sell rung", () => {
    // EPS 10 × exit P/E 15 × no growth over 1Y → target 150; 20% rung = 125, 0% rung = 150.
    const b = bars([130, 130, 120, 140, 155, 150]);
    const run = runBacktestEngine({
      market: market(b, {
        fundamentals: [{ filedAt: "2019-12-31", epsTtm: 10, fcfPerShare: null }],
      }),
      strategy: createStrategyRunner(
        {
          kind: "thesis_rule",
          exitPe: 15,
          epsGrowthPct: 0,
          horizonYears: 1,
          buyHurdlePct: 20,
          sellHurdlePct: 0,
          maxWeightPct: 100,
        },
        12_000,
      ),
      initialCapital: 12_000,
      costs: NO_COSTS,
    });
    expect(run.days[1]?.nav).toBe(12_000);
    expect(run.days[3]?.nav).toBeCloseTo((12_000 / 120) * 140, 9);
    expect(run.finalShares).toBe(0);
    expect(run.finalCash).toBeCloseTo((12_000 / 120) * 155, 9);
  });
});

describe("runStrategyLab", () => {
  const cfg: BacktestConfig = {
    ticker: "TEST",
    startDate: "2020-01-01",
    endDate: "2021-12-31",
    initialCapital: 100_000,
    commissionBps: 5,
    slippageBps: 5,
    reinvestDividends: true,
    riskFreeRatePct: 2,
    strategy: { kind: "periodic_rebalance", targetWeightPct: 60, everyDays: 21 },
  };

  it("runs the 5×5 neighbourhood and counts every trial in the experiment", () => {
    const out = runStrategyLab({
      config: cfg,
      market: market(gbm(500, 11)),
      priorTrialSharpes: [0.01, 0.02],
    });
    if (!out.ok) throw new Error(out.reason);
    const { honesty, leverageMirror, metrics, curve } = out.result;
    expect(honesty.runTrials).toBe(25);
    expect(honesty.experimentTrials).toBe(27);
    expect(honesty.sensitivity.center).toEqual([2, 2]);
    expect(honesty.deflated?.trials).toBe(27);
    expect(honesty.pbo?.combinations).toBe(252);
    expect(honesty.walkForward?.folds.length).toBe(5);
    expect(leverageMirror.marginCallDropPct).toBeCloseTo(33.33, 2);
    expect(leverageMirror.maxDrawdownPct).toBeLessThan(metrics.maxDrawdownPct ?? 0);
    expect(curve.length).toBeLessThanOrEqual(401);
    expect(curve[curve.length - 1]?.date).toBe(out.result.coverage.lastDate);
  });

  it("refuses short samples and fundamentals strategies without filings", () => {
    expect(runStrategyLab({ config: cfg, market: market(gbm(30, 3)) })).toEqual({
      ok: false,
      reason: "insufficient_bars",
    });
    const band: BacktestConfig = {
      ...cfg,
      strategy: {
        kind: "valuation_band",
        metric: "pe",
        cheap: 12,
        rich: 25,
        maxWeightPct: 100,
        minWeightPct: 0,
      },
    };
    expect(runStrategyLab({ config: band, market: market(gbm(300, 3)) })).toEqual({
      ok: false,
      reason: "no_fundamentals",
    });
  });
});
