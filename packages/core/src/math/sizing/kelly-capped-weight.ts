import type { ThesisDetail } from "../../schemas/research";
import { classifyMissingOdds, describeMissingOdds } from "../display/display-format";
import { calculateResearchReadiness } from "../research-readiness";
import { hasInvalidValuationInput, roundTo } from "../valuation-scenarios";
import {
  calculateDiscreteKelly,
  type DiscreteKellyResult,
  type KellyAdjustmentDetail,
} from "./kelly-discrete";

export interface KellySizingOptions {
  fraction?: number;
  applyReadinessDiscount?: boolean;
  applyWarningHalving?: boolean;
}

export interface KellyWeightSuggestion {
  minPct: number;
  maxPct: number;
  rationale: string;
  unsized?: boolean;
  fullKellyPct?: number;
  expectedLogGrowth?: number;
  probabilityOfLoss?: number;
  adjustments?: KellyAdjustmentDetail[];
  discreteKelly?: DiscreteKellyResult;
}

function buildKellyAdjustments(
  readiness: number,
  hasWarning: boolean,
  options?: KellySizingOptions,
) {
  return [
    {
      id: "readiness_discount",
      label: `研究成熟度系数 (${readiness}%)`,
      enabled: options?.applyReadinessDiscount ?? true,
      multiplier: roundTo(0.72 + (readiness / 100) * 0.28, 3),
    },
    {
      id: "warning_halving",
      label: "预警假设折半",
      enabled: (options?.applyWarningHalving ?? true) && hasWarning,
      multiplier: 0.5,
    },
  ];
}

const MAX_SINGLE_POSITION_PCT = 25;

export function describeKellyFraction(fraction: number): string {
  if (Math.abs(fraction - 1) < 1e-9) return "全凯利";
  if (Math.abs(fraction - 0.5) < 1e-9) return "半凯利";
  if (Math.abs(fraction - 0.25) < 1e-9) return "四分之一凯利";
  return `${roundTo(fraction, 2)}× 凯利`;
}

function formatKellySuggestion(
  kelly: DiscreteKellyResult,
  fraction: number,
  requestedCapPct: number,
): KellyWeightSuggestion {
  if (kelly.fullKellyFraction <= 0) {
    return {
      minPct: 0,
      maxPct: 0,
      rationale: "三情景离散期望回报未达正对数效用，建议 0% 观察。",
      fullKellyPct: 0,
      expectedLogGrowth: 0,
      probabilityOfLoss: kelly.probabilityOfLoss,
      adjustments: kelly.adjustments,
      discreteKelly: kelly,
    };
  }
  const boundedMax = Math.round(kelly.cappedPct);
  const minPct =
    boundedMax < 2 ? 0 : Math.min(boundedMax, Math.max(2, Math.floor(boundedMax * 0.55)));
  const activeTags = kelly.adjustments
    .filter((a) => a.enabled && a.multiplier < 1)
    .map((a) => a.label);
  const fractionLabel = describeKellyFraction(fraction);
  const suffix =
    activeTags.length > 0
      ? `（${fractionLabel}，含 ${activeTags.join("、")}）`
      : `（${fractionLabel}并受单票上限约束）`;
  const capNote =
    requestedCapPct > MAX_SINGLE_POSITION_PCT
      ? ` · 档案上限 ${roundTo(requestedCapPct, 1)}% 已按单票 ${MAX_SINGLE_POSITION_PCT}% 封顶`
      : "";
  return {
    minPct,
    maxPct: boundedMax,
    rationale: `离散三情景全凯利 ${kelly.fullKellyPct}% · 亏损概率 ${Math.round(kelly.probabilityOfLoss * 100)}%${suffix}${capNote}`,
    fullKellyPct: kelly.fullKellyPct,
    expectedLogGrowth: kelly.expectedLogGrowth,
    probabilityOfLoss: kelly.probabilityOfLoss,
    adjustments: kelly.adjustments,
    discreteKelly: kelly,
  };
}

export function suggestKellyCappedWeight(
  thesis: ThesisDetail,
  options?: KellySizingOptions,
): KellyWeightSuggestion {
  const cap = Math.max(1, Math.min(MAX_SINGLE_POSITION_PCT, thesis.targetMaxWeightPct));
  const fraction = options?.fraction ?? 0.5;
  if (hasInvalidValuationInput(thesis)) {
    return { minPct: 0, maxPct: 0, rationale: "估值输入待完善，暂不测算凯利仓位。", unsized: true };
  }
  const missing = classifyMissingOdds(thesis.valuation);
  if (thesis.status === "archived_veto" || missing === "no_upside") {
    return { minPct: 0, maxPct: 0, rationale: "当前已否决或中性空间不足，建议保持 0% 观察。" };
  }
  if (missing) {
    return {
      minPct: 0,
      maxPct: 0,
      rationale: `${describeMissingOdds(thesis.valuation)}，暂不测算凯利仓位。`,
      unsized: true,
    };
  }
  const readiness = calculateResearchReadiness(thesis).scorePct;
  const hasWarning = thesis.hypotheses.some((h) => h.status === "warning");
  const { bear, base, bull } = thesis.valuation;
  const kelly = calculateDiscreteKelly({
    scenarios: [
      { probability: bear.probability, returnPct: bear.returnPct },
      { probability: base.probability, returnPct: base.returnPct },
      { probability: bull.probability, returnPct: bull.returnPct },
    ],
    fraction,
    capPct: cap,
    adjustments: buildKellyAdjustments(readiness, hasWarning, options),
  });
  return formatKellySuggestion(kelly, fraction, thesis.targetMaxWeightPct);
}
