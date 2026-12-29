import type { ValuationScenarioSummary } from "../schemas/thesis";
import { classifyMissingOdds, isUntouchedScenarioSet } from "./display/display-format";
import { roundTo } from "./valuation-scenarios";

const TRAILING_QUARTERS = 4;

export function sumTrailingEps(
  quarterlies: readonly { dilutedEps: number | null }[],
): number | null {
  const recent = quarterlies.slice(-TRAILING_QUARTERS).map((q) => q.dilutedEps);
  if (recent.length < TRAILING_QUARTERS) return null;
  const known = recent.filter((eps): eps is number => eps !== null);
  return known.length === TRAILING_QUARTERS
    ? roundTo(
        known.reduce((sum, eps) => sum + eps, 0),
        2,
      )
    : null;
}

export type ProbabilityPresetId = "balanced" | "conservative" | "conviction";

export interface ProbabilityPreset {
  id: ProbabilityPresetId;
  label: string;
  bear: number;
  base: number;
  bull: number;
}

export const PROBABILITY_PRESETS: readonly ProbabilityPreset[] = [
  { id: "balanced", label: "均衡 25/50/25", bear: 0.25, base: 0.5, bull: 0.25 },
  { id: "conservative", label: "审慎 40/45/15", bear: 0.4, base: 0.45, bull: 0.15 },
  { id: "conviction", label: "高确信 15/55/30", bear: 0.15, base: 0.55, bull: 0.3 },
];

export interface ImpliedExpectations {
  marginOfSafetyPct: number | null;
  expectedMarginOfSafetyPct: number | null;
  hurdleEntry15: number | null;
  hurdleEntry20: number | null;
  isBelowHurdle15: boolean;
  impliedEpsAtBasePe: number | null;
  impliedEpsCagrPct: number | null;
  baseEpsCagrPct: number | null;
  expectationsGapPct: number | null;
}

function safeCagrPct(start: number, end: number, years: number): number | null {
  if (start <= 0 || end <= 0 || years <= 0) return null;
  return roundTo(((end / start) ** (1 / years) - 1) * 100, 1);
}

export function matchProbabilityPreset(
  bear: number,
  base: number,
  bull: number,
): ProbabilityPresetId | null {
  const hit = PROBABILITY_PRESETS.find(
    (p) =>
      Math.abs(p.bear - bear) < 0.01 &&
      Math.abs(p.base - base) < 0.01 &&
      Math.abs(p.bull - bull) < 0.01,
  );
  return hit?.id ?? null;
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function marginPct(target: number, price: number): number | null {
  return isPositiveFinite(target) && isPositiveFinite(price)
    ? roundTo(((target - price) / target) * 100, 1)
    : null;
}

function hurdleEntry(target: number, rate: number, years: number): number | null {
  return isPositiveFinite(target) ? roundTo(target / (1 + rate) ** years, 2) : null;
}

function epsExpectations(
  summary: ValuationScenarioSummary,
  impliedEpsAtBasePe: number | null,
  trailingEps: number | null | undefined,
  years: number,
) {
  const usable = typeof trailingEps === "number" && trailingEps > 0;
  const trailing = usable && !isUntouchedScenarioSet(summary) ? trailingEps : null;
  const impliedEpsCagrPct =
    trailing !== null && impliedEpsAtBasePe !== null
      ? safeCagrPct(trailing, impliedEpsAtBasePe, years)
      : null;
  const baseEpsCagrPct = trailing !== null ? safeCagrPct(trailing, summary.base.eps, years) : null;
  const expectationsGapPct =
    impliedEpsCagrPct !== null && baseEpsCagrPct !== null
      ? roundTo(baseEpsCagrPct - impliedEpsCagrPct, 1)
      : null;
  return { impliedEpsCagrPct, baseEpsCagrPct, expectationsGapPct };
}

export function calculateImpliedExpectations(params: {
  summary: ValuationScenarioSummary;
  trailingEps?: number | null;
}): ImpliedExpectations {
  const { summary, trailingEps } = params;
  const price = summary.currentPrice;
  const unset = isUntouchedScenarioSet(summary);
  const baseTarget = unset ? Number.NaN : summary.base.targetPrice;
  const expectedTarget = unset ? Number.NaN : summary.expectedTargetPrice;
  const years = Math.max(1, summary.horizonYears);
  const hurdleEntry15 = hurdleEntry(baseTarget, 0.15, years);
  const impliedEpsAtBasePe =
    !unset && summary.base.peMultiple > 0 && isPositiveFinite(price)
      ? roundTo(price / summary.base.peMultiple, 2)
      : null;
  return {
    marginOfSafetyPct: marginPct(baseTarget, price),
    expectedMarginOfSafetyPct: marginPct(expectedTarget, price),
    hurdleEntry15,
    hurdleEntry20: hurdleEntry(baseTarget, 0.2, years),
    isBelowHurdle15:
      isPositiveFinite(price) &&
      hurdleEntry15 !== null &&
      price <= hurdleEntry15 &&
      classifyMissingOdds(summary) === null,
    impliedEpsAtBasePe,
    ...epsExpectations(summary, impliedEpsAtBasePe, trailingEps, years),
  };
}

export type ValuationGapKind = "margin" | "premium";

export interface ValuationGap {
  kind: ValuationGapKind;
  label: "安全边际" | "溢价";
  magnitudePct: number;
}

export const MISSING_MARGIN_REASON = "目标价或现价无效，无法计算安全边际";
export const UNSET_SCENARIO_REASON = "尚未设定三情景";

export function describeMissingMargin(
  summary: Pick<ValuationScenarioSummary, "bear" | "base" | "bull">,
): string {
  return isUntouchedScenarioSet(summary) ? UNSET_SCENARIO_REASON : MISSING_MARGIN_REASON;
}

export function describeValuationGap(marginOfSafetyPct: number | null): ValuationGap | null {
  if (marginOfSafetyPct === null || !Number.isFinite(marginOfSafetyPct)) return null;
  if (marginOfSafetyPct >= 0) {
    return { kind: "margin", label: "安全边际", magnitudePct: marginOfSafetyPct };
  }
  return { kind: "premium", label: "溢价", magnitudePct: -marginOfSafetyPct };
}
