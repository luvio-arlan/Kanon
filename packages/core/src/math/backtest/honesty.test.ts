import { describe, expect, it } from "vitest";
import { createMulberry32, sampleStandardNormal } from "../simulation/prng";
import { expectedMaxSharpe, probabilisticSharpe } from "./deflated-sharpe";
import { runBacktestEngine } from "./engine";
import { computeLeverageMirror } from "./leverage-mirror";
import { probabilityOfBacktestOverfitting } from "./pbo";
import { normCdf, normInv } from "./stats";
import { createStrategyRunner } from "./strategies";
import type { BacktestBar, PitFundamentalSnapshot } from "./types";
import { walkForward } from "./walk-forward";

function noiseFamily(configs: number, length: number, seed: number, edge = 0): number[][] {
  const rng = createMulberry32(seed);
  return Array.from({ length: configs }, (_, n) =>
    Array.from({ length }, () => (n === 0 ? edge : 0) + 0.01 * sampleStandardNormal(rng)),
  );
}

describe("normal distribution helpers", () => {
  it("normCdf and normInv agree with reference quantiles", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 7);
    expect(normCdf(1.959964)).toBeCloseTo(0.975, 6);
    expect(normInv(0.99)).toBeCloseTo(2.326348, 5);
    expect(normInv(0.001)).toBeCloseTo(-3.090232, 5);
    for (const p of [0.01, 0.2, 0.5, 0.8, 0.999]) expect(normCdf(normInv(p))).toBeCloseTo(p, 6);
  });
});

describe("Deflated Sharpe Ratio — Bailey & López de Prado (2014) numerical example", () => {
  // 100 trials, Var[SR] = 0.5 annualized, best SR 2.5 annualized over 5Y daily (T = 1250),
  // skew −3, kurtosis 10 → SR0 ≈ 0.1132 per day and DSR ≈ 0.9004.
  it("reproduces E[max SR] and DSR", () => {
    const sr0 = expectedMaxSharpe(0.5 / 250, 100);
    expect(sr0).toBeCloseTo(0.1132, 4);
    const dsr = probabilisticSharpe({
      sharpe: 2.5 / Math.sqrt(250),
      benchmark: sr0,
      observations: 1250,
      skew: -3,
      kurtosis: 10,
    });
    expect(dsr).toBeCloseTo(0.9004, 3);
  });

  it("more trials raise the bar a candidate must clear", () => {
    expect(expectedMaxSharpe(0.002, 1000)).toBeGreaterThan(expectedMaxSharpe(0.002, 10));
    expect(expectedMaxSharpe(0.002, 1)).toBe(0);
  });
});

describe("PBO via CSCV", () => {
  it("is high for a pure-noise strategy family and low when one config truly dominates", () => {
    // Single draws scatter widely (≈0.1–0.7); the 12-seed mean sits near the theoretical 0.5.
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    const noise = seeds.map((s) => probabilityOfBacktestOverfitting(noiseFamily(30, 1000, s)));
    const meanPbo = noise.reduce((acc, r) => acc + (r?.pbo ?? 0), 0) / seeds.length;
    expect(noise[0]?.combinations).toBe(252);
    expect(meanPbo).toBeGreaterThan(0.35);
    for (const s of seeds.slice(0, 4)) {
      const skilled = probabilityOfBacktestOverfitting(noiseFamily(30, 1000, s, 0.004));
      expect(skilled?.pbo ?? 1).toBeLessThan(0.05);
    }
  });

  it("needs at least two configs and enough observations", () => {
    expect(probabilityOfBacktestOverfitting(noiseFamily(1, 1000, 1))).toBeNull();
    expect(probabilityOfBacktestOverfitting(noiseFamily(5, 20, 1))).toBeNull();
  });
});

describe("walk-forward", () => {
  it("scores the in-sample winner only on the following untouched segment", () => {
    const series = noiseFamily(10, 600, 9);
    const dates = series[0]?.map((_, i) => `d${String(i).padStart(4, "0")}`) ?? [];
    const report = walkForward(series, dates);
    expect(report?.folds.length).toBe(5);
    for (const f of report?.folds ?? []) expect(f.testStart > f.trainEnd).toBe(true);
    expect(report?.outOfSampleSharpe ?? 0).toBeLessThan(report?.inSampleSharpe ?? 0);
  });
});

describe("leverage mirror (warning only)", () => {
  it("2× deepens the drawdown and flags margin calls after a 33% fall", () => {
    const returns = [...Array(50).fill(0.001), ...Array(40).fill(-0.012), ...Array(50).fill(0.002)];
    let w = 1;
    const wealth = returns.map((r) => {
      w *= 1 + r;
      return w;
    });
    const mirror = computeLeverageMirror(returns, wealth, 0);
    expect(mirror.marginCallDropPct).toBeCloseTo(33.33, 2);
    expect(mirror.maxDrawdownPct).toBeLessThan(-55);
    expect(mirror.marginCallProbabilityPct).toBeGreaterThan(0);
    expect(computeLeverageMirror([0.01, -0.6], [1.01, 0.404], 0).wipedOut).toBe(true);
  });
});

describe("no look-ahead: fundamentals stay invisible until after the filing date", () => {
  it("a snapshot filed on day k cannot change any NAV up to and including day k", () => {
    const rng = createMulberry32(2718);
    let p = 100;
    const bars: BacktestBar[] = Array.from({ length: 120 }, (_, i) => {
      p *= Math.exp(0.02 * sampleStandardNormal(rng));
      return { date: new Date(Date.UTC(2021, 0, 1 + i)).toISOString().slice(0, 10), close: p };
    });
    const base: PitFundamentalSnapshot[] = [{ filedAt: "2020-12-01", epsTtm: 5, fcfPerShare: 4 }];
    const run = (fundamentals: PitFundamentalSnapshot[]) =>
      runBacktestEngine({
        market: { bars, splits: [], dividends: [], fundamentals },
        strategy: createStrategyRunner(
          {
            kind: "valuation_band",
            metric: "pe",
            cheap: 15,
            rich: 25,
            maxWeightPct: 100,
            minWeightPct: 0,
          },
          10_000,
        ),
        initialCapital: 10_000,
        costs: { commissionBps: 5, slippageBps: 5, reinvestDividends: true },
      }).days.map((d) => d.nav);
    for (const k of [10, 40, 77, 110]) {
      const filedAt = bars[k]?.date ?? "";
      const shocked = run([...base, { filedAt, epsTtm: 50, fcfPerShare: 40 }]);
      const reference = run(base);
      expect(shocked.slice(0, k + 1)).toEqual(reference.slice(0, k + 1));
      expect(shocked.slice(k + 1)).not.toEqual(reference.slice(k + 1));
    }
  });
});
