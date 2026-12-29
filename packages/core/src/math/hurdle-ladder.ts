import type { ValuationScenarioSummary } from "../schemas/thesis";
import { classifyMissingOdds, isUntouchedScenarioSet } from "./display/display-format";
import { UNSET_SCENARIO_REASON } from "./implied-expectations";
import { roundTo } from "./valuation-scenarios";

export interface HurdleRung {
  hurdlePct: number;
  entryPrice: number;
  gapFromCurrentPct: number;
  met: boolean;
}

export interface HurdleLadderReport {
  currentPrice: number;
  baseTargetPrice: number;
  horizonYears: number;
  impliedBaseIrrPct: number;
  expectedValueReturnPct: number;
  breakevenWinRatePct: number | null;
  rungs: HurdleRung[];
}

const DEFAULT_HURDLES = [10, 15, 20, 25] as const;

export function hurdleEntryPrice(target: number, hurdlePct: number, years: number): number {
  return target / (1 + hurdlePct / 100) ** years;
}

export function breakevenWinRatePct(riskRewardRatio: number | null): number | null {
  const noDownside = riskRewardRatio === null;
  if (noDownside) return 0;
  const noUpside = !Number.isFinite(riskRewardRatio) || riskRewardRatio <= 0;
  if (noUpside) return null;
  return roundTo((1 / (1 + riskRewardRatio)) * 100, 1);
}

export function describeHurdleLadderGap(
  summary: Pick<ValuationScenarioSummary, "currentPrice" | "bear" | "base" | "bull">,
): string | null {
  if (!Number.isFinite(summary.currentPrice) || summary.currentPrice <= 0) return "现价缺失";
  if (!Number.isFinite(summary.base.targetPrice) || summary.base.targetPrice <= 0) {
    return "中性目标价未设定";
  }
  if (isUntouchedScenarioSet(summary)) return UNSET_SCENARIO_REASON;
  return null;
}

export function calculateHurdleLadder(
  summary: ValuationScenarioSummary,
  hurdles: readonly number[] = DEFAULT_HURDLES,
): HurdleLadderReport | null {
  if (describeHurdleLadderGap(summary) !== null) return null;
  const price = summary.currentPrice;
  const target = summary.base.targetPrice;
  const years = Math.max(1, summary.horizonYears);

  const rungs: HurdleRung[] = hurdles.map((hurdlePct) => {
    const entryPrice = roundTo(hurdleEntryPrice(target, hurdlePct, years), 2);
    const gapFromCurrentPct = roundTo(((entryPrice - price) / price) * 100, 1);
    return {
      hurdlePct,
      entryPrice,
      gapFromCurrentPct,
      met: price <= entryPrice,
    };
  });

  const expectedValueReturnPct = roundTo(((summary.expectedTargetPrice - price) / price) * 100, 1);

  return {
    currentPrice: price,
    baseTargetPrice: target,
    horizonYears: years,
    impliedBaseIrrPct: summary.base.cagrPct,
    expectedValueReturnPct,
    breakevenWinRatePct:
      classifyMissingOdds(summary) === null ? breakevenWinRatePct(summary.riskRewardRatio) : null,
    rungs,
  };
}
