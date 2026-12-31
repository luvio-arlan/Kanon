import { describe, expect, it } from "vitest";
import { calculateValuationScenarios, repriceValuationSummary } from "../valuation-scenarios";
import {
  compareOddsDesc,
  describeMissingOdds,
  describeStaleModel,
  formatFixedOrMissing,
  formatOdds,
  formatPct,
  formatPrice2,
  formatSampleRate,
  formatSummaryOdds,
  isOddsAtLeast,
  isOutlierGrowthPct,
  isUntouchedScenarioSet,
} from "./display-format";

const scenario = (eps: number, pe: number, probability: number) => ({
  eps,
  peMultiple: pe,
  probability,
});

describe("formatOdds", () => {
  it("uses one precision everywhere and never shows 0.00× or ∞", () => {
    expect(formatOdds(1.857)).toBe("1.86×");
    expect(formatOdds(0)).toBe("—");
    expect(formatOdds(null)).toBe("—");
    expect(formatOdds(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("gives one odds value for one price across repriced surfaces", () => {
    const stored = calculateValuationScenarios({
      currentPrice: 138,
      horizonYears: 3,
      bear: scenario(4, 25, 0.25),
      base: scenario(6, 35, 0.55),
      bull: scenario(8, 40, 0.2),
    });
    const live = repriceValuationSummary(stored, 134.96);
    const again = repriceValuationSummary(live, 134.96);
    expect(formatOdds(live.riskRewardRatio)).toBe(formatOdds(again.riskRewardRatio));
    expect(formatOdds(live.riskRewardRatio)).not.toBe(formatOdds(stored.riskRewardRatio));
  });
});

describe("describeMissingOdds", () => {
  const at = (price: number, bear: number, base: number, bull: number) => ({
    currentPrice: price,
    bear: { targetPrice: bear },
    base: { targetPrice: base },
    bull: { targetPrice: bull },
  });

  it("distinguishes unavailable odds from a measured ratio in compact views", () => {
    const summary = { ...at(100, 80, 150, 200), riskRewardRatio: 2.5 };
    const explain = { explainMissing: true };
    expect(formatSummaryOdds(summary, explain)).toBe("2.50×");
    expect(formatSummaryOdds({ ...summary, modelPrice: 350 }, explain)).toBe("— 待重估");
    expect(formatSummaryOdds({ ...summary, riskRewardRatio: null }, explain)).toBe("— 数据不足");
    const flat = { ...summary, currentPrice: 150 };
    expect(formatSummaryOdds(flat, explain)).toBe("— 中性无上行");
    expect(describeMissingOdds(flat)).toBe("现价等于中性目标");
  });

  it("explains why odds are missing", () => {
    expect(describeMissingOdds(at(100, 100, 100, 100))).toBe("尚未设定三情景");
    expect(isUntouchedScenarioSet(at(100, 100, 100, 100))).toBe(true);
    expect(describeMissingOdds(at(830, 90, 175, 256))).toBe("现价已高于中性目标");
    expect(describeMissingOdds(at(100, 110, 150, 200))).toBe("悲观目标不低于现价，下行未定义");
    expect(describeMissingOdds(at(100, 80, 150, 200))).toBeNull();
  });
});

describe("small formatters", () => {
  it("treats an empty sample as missing, not 100%", () => {
    expect(formatSampleRate(100, 0)).toBe("—");
    expect(formatSampleRate(66.6, 3)).toBe("67%");
  });

  it("rounds raw float prices for display", () => {
    expect(formatPrice2(327.940801234)).toBe("327.94");
    expect(formatPrice2(null)).toBe("");
  });
});

describe("isOutlierGrowthPct", () => {
  it("flags growth rates computed from a tiny base", () => {
    expect(isOutlierGrowthPct(196.2)).toBe(true);
    expect(isOutlierGrowthPct(-75)).toBe(true);
    expect(isOutlierGrowthPct(18)).toBe(false);
    expect(isOutlierGrowthPct(null)).toBe(false);
  });
});

describe("describeStaleModel", () => {
  const summary = (currentPrice: number, modelPrice?: number) => ({
    currentPrice,
    modelPrice,
    bear: { targetPrice: 80 },
    base: { targetPrice: 175 },
    bull: { targetPrice: 256 },
    riskRewardRatio: 0,
  });

  it("stops computing odds when price has drifted far from the model price", () => {
    expect(describeStaleModel(summary(831, 108))).toContain("+669%");
    expect(formatSummaryOdds(summary(831, 108))).toBe("—");
    expect(describeStaleModel(summary(112, 108))).toBeNull();
    expect(describeStaleModel(summary(112))).toBeNull();
  });

  it("records the model price when repricing", () => {
    const stored = calculateValuationScenarios({
      currentPrice: 108,
      horizonYears: 3,
      bear: scenario(4, 20, 0.25),
      base: scenario(7, 25, 0.55),
      bull: scenario(9, 28, 0.2),
    });
    const live = repriceValuationSummary(stored, 831);
    expect(live.modelPrice).toBe(108);
    expect(repriceValuationSummary(live, 840).modelPrice).toBe(108);
  });
});

describe("formatPct", () => {
  it("renders missing values as an em dash", () => {
    expect(formatPct(null)).toBe("—");
    expect(formatPct(Number.NaN)).toBe("—");
  });

  it("supports decimals, explicit sign and the pct unit", () => {
    expect(formatPct(12.345)).toBe("12.3%");
    expect(formatPct(5, 0, { signed: true })).toBe("+5%");
    expect(formatPct(-5, 0, { signed: true })).toBe("-5%");
    expect(formatPct(1.25, 1, { signed: true, unit: "pct" })).toBe("+1.3pct");
  });

  it("shows a move that rounds to zero without a sign", () => {
    expect(formatPct(-0.04, 1, { signed: true })).toBe("0.0%");
    expect(formatPct(0.04, 1, { signed: true })).toBe("0.0%");
    expect(formatPct(-0.06, 1, { signed: true })).toBe("-0.1%");
  });
});

describe("rounding matches the on-screen number format", () => {
  it("rounds decimal halves away from zero instead of following binary drift", () => {
    expect(formatFixedOrMissing(130.45, 1, "$")).toBe("$130.5");
    expect(formatPct(1.005, 2)).toBe("1.01%");
    expect(formatOdds(1.005)).toBe("1.01×");
    expect(formatFixedOrMissing(12345.6, 1)).toBe("12345.6");
  });
});

describe("odds ordering without magic numbers", () => {
  it("ranks unbounded odds (no downside) first and a real 120x above 99", () => {
    const sorted = [2, null, 120, 0, undefined].sort(compareOddsDesc);
    expect(sorted).toEqual([null, 120, 2, 0, undefined]);
    expect(compareOddsDesc(null, null)).toBe(0);
  });
  it("never treats unknown odds as passing a threshold", () => {
    expect(isOddsAtLeast(null, 2.5)).toBe(false);
    expect(isOddsAtLeast(2.5, 2.5)).toBe(true);
    expect(isOddsAtLeast(Number.NaN, 0)).toBe(false);
  });
});
