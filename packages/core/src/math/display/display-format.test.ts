import { describe, expect, it } from "vitest";
import { calculateValuationScenarios, repriceValuationSummary } from "../valuation-scenarios";
import {
  describeMissingOdds,
  formatOdds,
  formatPrice2,
  formatSampleRate,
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
