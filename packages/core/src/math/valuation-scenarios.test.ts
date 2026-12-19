import { describe, expect, it } from "vitest";
import {
  detectScenarioBreach,
  repriceWithQuotes,
  resolvePriceBasis,
  scenarioBreachMessage,
} from "./scenario-signals";
import {
  calculateAverageRiskReward,
  calculatePriceMarkerPosition,
  calculateValuationScenarios,
  relativeChangePct,
  repriceValuationSummary,
  roundTo,
  sanitizeValuationInput,
} from "./valuation-scenarios";

describe("roundTo", () => {
  it("rounds floating-point edge values deterministically without -0", () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(-0.0001, 2)).toBe(0);
    expect(Object.is(roundTo(-0.0001, 2), -0)).toBe(false);
  });
});

describe("calculateValuationScenarios", () => {
  it("computes Micron (MU) 3-year valuation targets, CAGR, odds, and expected value", () => {
    const result = calculateValuationScenarios({
      currentPrice: 108,
      horizonYears: 3,
      bear: { eps: 7.5, peMultiple: 12 },
      base: { eps: 12.5, peMultiple: 14 },
      bull: { eps: 16.0, peMultiple: 16 },
    });

    expect(result.bear.targetPrice).toBe(90);
    expect(result.base.targetPrice).toBe(175);
    expect(result.bull.targetPrice).toBe(256);

    expect(result.upsidePct).toBe(62);
    expect(result.bullUpsidePct).toBe(137);
    expect(result.downsidePct).toBe(16.7);
    expect(result.riskRewardRatio).toBe(3.72);
    expect(result.bullRiskRewardRatio).toBe(8.22);
    expect(result.isAsymmetricFloor).toBe(false);
    expect(result.expectedTargetPrice).toBe(174);
    expect(result.expectedReturnPct).toBe(61.1);
    expect(result.base.cagrPct).toBe(17.5);
    expect(result.convictionZone).toBe("attractive");
  });

  it("handles asymmetric margin-of-safety floor where bear target >= current price", () => {
    const result = calculateValuationScenarios({
      currentPrice: 95,
      horizonYears: 3,
      bear: { eps: 8, peMultiple: 12 },
      base: { eps: 11, peMultiple: 15 },
      bull: { eps: 14, peMultiple: 18 },
    });

    expect(result.bear.targetPrice).toBe(96);
    expect(result.downsidePct).toBe(-1.1);
    expect(result.riskRewardRatio).toBeNull();
    expect(result.bullRiskRewardRatio).toBeNull();
    expect(result.isAsymmetricFloor).toBe(true);
    expect(result.convictionZone).toBe("attractive");
  });

  it("classifies stretched valuation when base target is below current price", () => {
    const result = calculateValuationScenarios({
      currentPrice: 200,
      horizonYears: 2,
      bear: { eps: 5, peMultiple: 20 },
      base: { eps: 6, peMultiple: 30 },
      bull: { eps: 8, peMultiple: 32 },
    });

    expect(result.base.targetPrice).toBe(180);
    expect(result.upsidePct).toBe(-10);
    expect(result.riskRewardRatio).toBe(0);
    expect(result.convictionZone).toBe("stretched");
  });

  it("classifies balanced valuation when risk/reward is between 1.2 and 2.5", () => {
    const result = calculateValuationScenarios({
      currentPrice: 138,
      horizonYears: 3,
      bear: { eps: 4.4, peMultiple: 24 },
      base: { eps: 6.2, peMultiple: 32 },
      bull: { eps: 7.5, peMultiple: 36 },
    });

    expect(result.bear.targetPrice).toBe(105.6);
    expect(result.base.targetPrice).toBe(198.4);
    expect(result.riskRewardRatio).toBe(1.86);
    expect(result.convictionZone).toBe("balanced");
  });

  it("supports custom scenario probabilities that sum to 1", () => {
    const result = calculateValuationScenarios({
      currentPrice: 100,
      horizonYears: 3,
      bear: { eps: 8, peMultiple: 10, probability: 0.2 },
      base: { eps: 10, peMultiple: 15, probability: 0.6 },
      bull: { eps: 12, peMultiple: 20, probability: 0.2 },
    });

    expect(result.expectedTargetPrice).toBe(154);
    expect(result.expectedReturnPct).toBe(54);
  });

  it("rejects partial or non-unit scenario probabilities", () => {
    expect(() =>
      calculateValuationScenarios({
        currentPrice: 100,
        bear: { eps: 8, peMultiple: 10, probability: 0.3 },
        base: { eps: 10, peMultiple: 15, probability: 0.3 },
        bull: { eps: 12, peMultiple: 20, probability: 0.3 },
      }),
    ).toThrow(/sum to 1\.0/);

    expect(() =>
      calculateValuationScenarios({
        currentPrice: 100,
        bear: { eps: 8, peMultiple: 10, probability: 0.3 },
        base: { eps: 10, peMultiple: 15 },
        bull: { eps: 12, peMultiple: 20 },
      }),
    ).toThrow(/all three scenarios/);
  });

  it("rejects invalid non-positive or non-finite inputs", () => {
    expect(() =>
      calculateValuationScenarios({
        currentPrice: 0,
        bear: { eps: 5, peMultiple: 10 },
        base: { eps: 8, peMultiple: 15 },
        bull: { eps: 10, peMultiple: 20 },
      }),
    ).toThrow();

    expect(() =>
      calculateValuationScenarios({
        currentPrice: Number.NaN,
        bear: { eps: 5, peMultiple: 10 },
        base: { eps: 8, peMultiple: 15 },
        bull: { eps: 10, peMultiple: 20 },
      }),
    ).toThrow();

    expect(() =>
      calculateValuationScenarios({
        currentPrice: 100,
        bear: { eps: -2, peMultiple: 10 },
        base: { eps: 8, peMultiple: 15 },
        bull: { eps: 10, peMultiple: 20 },
      }),
    ).toThrow();
  });
  it("returns structured issues instead of silently fabricating EPS/PE for invalid inputs", () => {
    const negEps = sanitizeValuationInput({
      currentPrice: 100,
      horizonYears: 3,
      bear: { eps: 0, peMultiple: 12 },
      base: { eps: -2, peMultiple: 18 },
      bull: { eps: 8, peMultiple: 24 },
    });
    expect(negEps.ok).toBe(false);
    if (!negEps.ok) {
      expect(negEps.issues.map((i) => i.field)).toContain("bear.eps");
      expect(negEps.issues.map((i) => i.field)).toContain("base.eps");
    }

    const runaway = sanitizeValuationInput({
      currentPrice: 492.5,
      horizonYears: 5,
      bear: { eps: 50, peMultiple: 28 },
      base: { eps: 1.35e31, peMultiple: 999 },
      bull: { eps: 1.13e31, peMultiple: 35 },
    });
    expect(runaway.ok).toBe(false);
    if (!runaway.ok) {
      expect(runaway.issues.map((i) => i.field)).toContain("base.eps");
      expect(runaway.issues.map((i) => i.field)).toContain("base.peMultiple");
      expect(runaway.issues.map((i) => i.field)).toContain("bull.eps");
    }

    const badProbs = sanitizeValuationInput({
      currentPrice: 100,
      horizonYears: 3,
      bear: { eps: 5, peMultiple: 12, probability: 0.3 },
      base: { eps: 8, peMultiple: 16, probability: 0.3 },
      bull: { eps: 10, peMultiple: 20, probability: 0.3 },
    });
    expect(badProbs.ok).toBe(false);
    if (!badProbs.ok) {
      expect(badProbs.issues.map((i) => i.field)).toContain("probabilities");
    }

    const valid = sanitizeValuationInput({
      currentPrice: 108,
      horizonYears: 3,
      bear: { eps: 7.5, peMultiple: 12 },
      base: { eps: 12.5, peMultiple: 14 },
      bull: { eps: 16, peMultiple: 16 },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.input.base.eps).toBe(12.5);
      expect(valid.input.base.probability).toBe(0.5);
    }
  });
});

describe("calculatePriceMarkerPosition", () => {
  it("computes bounded percentage marker position between bear and bull targets", () => {
    expect(calculatePriceMarkerPosition(108, 90, 256)).toBe(10.8);
    expect(calculatePriceMarkerPosition(70, 90, 256)).toBe(0);
    expect(calculatePriceMarkerPosition(300, 90, 256)).toBe(100);
    expect(calculatePriceMarkerPosition(100, 100, 100)).toBeNull();
  });
});

describe("calculateAverageRiskReward", () => {
  it("averages finite risk/reward ratios while ignoring asymmetric null floors", () => {
    expect(calculateAverageRiskReward([3.72, 1.86])).toBe(2.79);
    expect(calculateAverageRiskReward([3.72, null])).toBe(3.72);
    expect(calculateAverageRiskReward([null, null])).toBeNull();
  });
});

describe("relativeChangePct", () => {
  it("measures change against the magnitude of the base and never emits NaN", () => {
    expect(relativeChangePct(-100, -50)).toBe(50);
    expect(relativeChangePct(200, 150)).toBe(-25);
    for (const [from, to] of [
      [0, 10],
      [null, 10],
      [10, undefined],
      [Number.NaN, 10],
      [10, Number.NaN],
      [Number.POSITIVE_INFINITY, 10],
    ] as const) {
      expect(relativeChangePct(from, to)).toBeNull();
    }
  });
});

describe("repriceValuationSummary", () => {
  const anchored = calculateValuationScenarios({
    currentPrice: 108,
    horizonYears: 3,
    bear: { eps: 7.5, peMultiple: 12 },
    base: { eps: 12.5, peMultiple: 14 },
    bull: { eps: 16.0, peMultiple: 16 },
  });

  it("re-derives odds against a live price far above every target", () => {
    const live = repriceValuationSummary(anchored, 756.75);
    expect(live.currentPrice).toBe(756.75);
    expect(live.base.targetPrice).toBe(175);
    expect(live.upsidePct).toBe(-76.9);
    expect(live.riskRewardRatio).toBe(0);
    expect(live.convictionZone).toBe("stretched");
  });

  it("returns the stored summary for missing, invalid or unchanged prices", () => {
    expect(repriceValuationSummary(anchored, null)).toBe(anchored);
    expect(repriceValuationSummary(anchored, Number.NaN)).toBe(anchored);
    expect(repriceValuationSummary(anchored, 0)).toBe(anchored);
    expect(repriceValuationSummary(anchored, 108.001)).toBe(anchored);
  });
});

describe("detectScenarioBreach", () => {
  const summary = calculateValuationScenarios({
    currentPrice: 120,
    horizonYears: 3,
    bear: { eps: 7, peMultiple: 14 },
    base: { eps: 12.5, peMultiple: 14 },
    bull: { eps: 16, peMultiple: 16 },
  });

  it("stays quiet while the price sits between the bear and bull targets", () => {
    expect(detectScenarioBreach(summary)).toEqual({ kind: "within" });
    expect(detectScenarioBreach(repriceValuationSummary(summary, 256))).toEqual({ kind: "within" });
  });

  it("flags a price above the bull target with its distance from that bound", () => {
    expect(detectScenarioBreach(repriceValuationSummary(summary, 739.65))).toEqual({
      kind: "above_bull",
      boundPrice: 256,
      distancePct: 188.9,
    });
  });

  it("flags a price below the bear target", () => {
    expect(detectScenarioBreach(repriceValuationSummary(summary, 73.5))).toEqual({
      kind: "below_bear",
      boundPrice: 98,
      distancePct: 25,
    });
  });
});

describe("scenarioBreachMessage", () => {
  it("names the breached bound and stays silent within range", () => {
    expect(scenarioBreachMessage({ kind: "within" })).toBeNull();
    expect(
      scenarioBreachMessage({ kind: "above_bull", boundPrice: 256, distancePct: 188.9 })?.title,
    ).toBe("现价高于乐观目标 188.9%");
    expect(
      scenarioBreachMessage({ kind: "below_bear", boundPrice: 98, distancePct: 25 }, "参考价")
        ?.title,
    ).toBe("参考价低于悲观目标 25.0%");
  });
});

describe("repriceWithQuotes", () => {
  const valuation = calculateValuationScenarios({
    currentPrice: 108,
    horizonYears: 3,
    bear: { eps: 7, peMultiple: 14 },
    base: { eps: 12.5, peMultiple: 14 },
    bull: { eps: 16, peMultiple: 16 },
  });
  const items = [
    { ticker: "MU", valuation },
    { ticker: "TSM", valuation },
  ];

  it("reprices only tickers with a quote so every view reads the same live odds", () => {
    const [mu, tsm] = repriceWithQuotes(items, { MU: { effectivePrice: 739.65 } });
    if (!mu) throw new Error("MU missing");
    expect(mu.valuation.currentPrice).toBe(739.65);
    expect(mu.valuation.convictionZone).toBe("stretched");
    expect(detectScenarioBreach(mu.valuation).kind).toBe("above_bull");
    expect(tsm).toBe(items[1]);
  });

  it("keeps identity when no quote moves the price", () => {
    const [mu] = repriceWithQuotes(items, { MU: { effectivePrice: 108 } });
    expect(mu).toBe(items[0]);
  });
});

describe("resolvePriceBasis", () => {
  it("labels a live quote and keeps the saved reference beside it", () => {
    expect(
      resolvePriceBasis(108, { effectivePrice: 739.65, asOf: "2026-12-14T21:00:00Z" }),
    ).toEqual({
      currentPrice: 739.65,
      referencePrice: 108,
      basis: "live",
      quoteAsOf: "2026-12-14T21:00:00Z",
    });
  });

  it("falls back to the reference price and says so when no quote is available", () => {
    expect(resolvePriceBasis(108, undefined)).toEqual({
      currentPrice: 108,
      referencePrice: 108,
      basis: "reference",
      quoteAsOf: null,
    });
  });
});
