import type { ThesisDetail } from "../schemas/research";
import { isAttractiveOdds, isUntouchedScenarioSet } from "./display/display-format";
import { calculateImpliedExpectations } from "./implied-expectations";
import { classifyEconomicFactor } from "./models/factor-clusters";
import { calculateResearchReadiness } from "./research-readiness";
import {
  calculateAverageRiskReward,
  hasInvalidValuationInput,
  roundTo,
} from "./valuation-scenarios";

export interface SectorExposure {
  sector: string;
  weightPct: number;
  count: number;
  overConcentrated: boolean;
}

export interface PortfolioAnalytics {
  activeCount: number;
  archivedCount: number;
  validatedHypotheses: number;
  watchingHypotheses: number;
  warningHypotheses: number;
  totalHypotheses: number;
  averageRiskReward: number | null;
  averageBaseCagrPct: number | null;
  averageMarginOfSafetyPct: number | null;
  averageReadinessPct: number | null;
  valuedCount: number;
  attractiveCount: number;
  balancedCount: number;
  stretchedCount: number;
  totalWeightPct: number;
  cashBufferPct: number;
  overAllocatedPct: number;
  weightedBaseCagrPct: number | null;
  sectorExposures: SectorExposure[];
  overCapTickers: string[];
  inBuyZoneCount: number;
  warningThesisCount: number;
}

function averageFinite(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  return roundTo(valid.reduce((s, v) => s + v, 0) / valid.length, 1);
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

function tallyHypotheses(active: readonly ThesisDetail[]) {
  const all = active.flatMap((item) => item.hypotheses);
  return {
    validated: all.filter((h) => h.status === "validated").length,
    watching: all.filter((h) => h.status === "watching").length,
    warning: all.filter((h) => h.status === "warning").length,
  };
}

export function isOverCap(currentWeightPct: number, targetMaxWeightPct: number): boolean {
  return roundTo(Math.max(0, currentWeightPct), 1) > roundTo(Math.max(0, targetMaxWeightPct), 1);
}

export function portfolioSectorOf(thesis: Pick<ThesisDetail, "sectorTag" | "ticker">): string {
  return classifyEconomicFactor(thesis.sectorTag, thesis.ticker);
}

function computeSectorExposures(active: readonly ThesisDetail[]): SectorExposure[] {
  const map = new Map<string, { weightPct: number; count: number }>();
  for (const item of active) {
    const sector = portfolioSectorOf(item);
    const curr = map.get(sector) ?? { weightPct: 0, count: 0 };
    map.set(sector, {
      weightPct: roundTo(curr.weightPct + Math.max(0, item.currentWeightPct), 1),
      count: curr.count + 1,
    });
  }
  return [...map.entries()]
    .map(([sector, stats]) => ({
      sector,
      weightPct: stats.weightPct,
      count: stats.count,
      overConcentrated: stats.weightPct > 35,
    }))
    .sort((a, b) => b.weightPct - a.weightPct);
}

function hasComparableValuation(t: ThesisDetail) {
  return (
    t.status === "active" && !hasInvalidValuationInput(t) && !isUntouchedScenarioSet(t.valuation)
  );
}

export function isInBuyZone(t: ThesisDetail) {
  return (
    hasComparableValuation(t) &&
    calculateImpliedExpectations({ summary: t.valuation }).isBelowHurdle15
  );
}

function computePositionMetrics(active: readonly ThesisDetail[], valued: readonly ThesisDetail[]) {
  const totalWeightPct = roundTo(
    active.reduce((sum, item) => sum + Math.max(0, item.currentWeightPct), 0),
    1,
  );
  const valuedWeightPct = valued.reduce((sum, item) => sum + Math.max(0, item.currentWeightPct), 0);
  const weightedBaseCagrPct =
    valuedWeightPct > 0
      ? roundTo(
          valued.reduce(
            (sum, item) => sum + Math.max(0, item.currentWeightPct) * item.valuation.base.cagrPct,
            0,
          ) / valuedWeightPct,
          1,
        )
      : null;
  const overCapTickers = active
    .filter((item) => isOverCap(item.currentWeightPct, item.targetMaxWeightPct))
    .map((item) => item.ticker);
  const inBuyZoneCount = valued.filter(isInBuyZone).length;
  const warningThesisCount = active.filter((item) =>
    item.hypotheses.some((h) => h.status === "warning"),
  ).length;

  return {
    totalWeightPct,
    cashBufferPct: Math.max(0, roundTo(100 - totalWeightPct, 1)),
    overAllocatedPct: Math.max(0, roundTo(totalWeightPct - 100, 1)),
    weightedBaseCagrPct,
    sectorExposures: computeSectorExposures(active),
    overCapTickers,
    inBuyZoneCount,
    warningThesisCount,
  };
}

export function calculatePortfolioAnalytics(theses: readonly ThesisDetail[]): PortfolioAnalytics {
  const active = theses.filter((t) => t.status === "active");
  const validVal = active.filter(hasComparableValuation);
  const hyp = tallyHypotheses(active);
  const readinessScores = active.map((t) => calculateResearchReadiness(t).scorePct);
  const margins = validVal
    .map((t) => calculateImpliedExpectations({ summary: t.valuation }).marginOfSafetyPct)
    .filter((m): m is number => m !== null);
  const cagrs = validVal.map((t) => t.valuation.base.cagrPct);
  const pos = computePositionMetrics(active, validVal);

  return {
    activeCount: active.length,
    archivedCount: theses.length - active.length,
    validatedHypotheses: hyp.validated,
    watchingHypotheses: hyp.watching,
    warningHypotheses: hyp.warning,
    totalHypotheses: active.reduce((sum, item) => sum + item.hypotheses.length, 0),
    averageRiskReward: calculateAverageRiskReward(validVal.map((t) => t.valuation.riskRewardRatio)),
    averageBaseCagrPct: averageFinite(cagrs),
    averageMarginOfSafetyPct: averageFinite(margins),
    averageReadinessPct: roundOrNull(averageFinite(readinessScores)),
    valuedCount: validVal.length,
    attractiveCount: validVal.filter((t) => isAttractiveOdds(t.valuation)).length,
    balancedCount: validVal.filter((t) => t.valuation.convictionZone === "balanced").length,
    stretchedCount: validVal.filter((t) => t.valuation.convictionZone === "stretched").length,
    ...pos,
  };
}
