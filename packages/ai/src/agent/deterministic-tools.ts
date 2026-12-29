import {
  analyzeSecQuality,
  calculateImpliedExpectations,
  calculateMultiStageFcffDcf,
  calculateTrueReverseDcf,
  defaultReverseRonic,
  describeUnsetScenarios,
  evaluateConsecutiveKpiPeriods,
  evaluateSafeKpiExpression,
  type MultiStageFcffInput,
  type MultiStageFcffResult,
  relativeChangePct,
  roundTo,
  type SecAnnualFinancial,
  type ThesisDetail,
  UNSET_SCENARIO_REASON,
} from "@kanon/core";

export function computeIcExpectations(
  thesis: ThesisDetail,
  annuals: readonly SecAnnualFinancial[],
) {
  const quality = analyzeSecQuality(annuals);
  const eps = quality?.latestEps;
  const exp = calculateImpliedExpectations({ summary: thesis.valuation, trailingEps: eps });
  const ronic = defaultReverseRonic(annuals);
  const unset = describeUnsetScenarios(thesis.valuation) !== null;
  const rdcf =
    !unset && eps != null && eps > 0
      ? calculateTrueReverseDcf({
          currentPrice: thesis.currentPrice,
          baseMetricPerShare: eps,
          horizonYears: thesis.horizonYears,
          hurdleRatePct: 15,
          terminalMultiple: thesis.valuation.base.peMultiple,
          historicalCagrPct: quality?.epsCagrPct ?? null,
          ronicPct: ronic,
        })
      : null;
  const rdcfGap = `${unset ? UNSET_SCENARIO_REASON : "暂缺正值每股收益"}，暂未测算 Reverse-DCF 隐含增速`;
  return { exp, rdcf, rdcfGap, epsPeriod: quality?.epsPeriod, ronic };
}

export interface PeriodComparisonResult {
  fromYear: string;
  toYear: string;
  revenueDeltaPct: number | null;
  grossMarginDeltaBps: number | null;
  fcfDeltaPct: number | null;
  epsDeltaPct: number | null;
}

export function runValuationWhatIfTool(
  baseInput: MultiStageFcffInput,
  overrides: Partial<MultiStageFcffInput>,
): {
  baseline: MultiStageFcffResult;
  scenario: MultiStageFcffResult;
  deltaPerShare: number;
  deltaPct: number;
} {
  const baseline = calculateMultiStageFcffDcf(baseInput);
  const scenario = calculateMultiStageFcffDcf({ ...baseInput, ...overrides });
  const deltaPerShare = roundTo(scenario.fairValuePerShare - baseline.fairValuePerShare, 2);
  const deltaPct =
    baseline.fairValuePerShare > 0
      ? roundTo((deltaPerShare / baseline.fairValuePerShare) * 100, 1)
      : 0;
  return { baseline, scenario, deltaPerShare, deltaPct };
}

export function compareSecPeriodsTool(
  annuals: readonly SecAnnualFinancial[],
  fromFiscalYear: string,
  toFiscalYear: string,
): PeriodComparisonResult | null {
  const a = annuals.find((r) => r.fiscalYear === fromFiscalYear);
  const b = annuals.find((r) => r.fiscalYear === toFiscalYear);
  if (!a || !b) return null;
  const grossMarginDeltaBps =
    a.grossMarginPct !== null && b.grossMarginPct !== null
      ? Math.round((b.grossMarginPct - a.grossMarginPct) * 100)
      : null;
  return {
    fromYear: a.fiscalYear,
    toYear: b.fiscalYear,
    revenueDeltaPct: relativeChangePct(a.revenue, b.revenue),
    grossMarginDeltaBps,
    fcfDeltaPct: relativeChangePct(a.freeCashFlow, b.freeCashFlow),
    epsDeltaPct: relativeChangePct(a.dilutedEps, b.dilutedEps),
  };
}

export function evaluateKpiRuleTool(params: {
  expression: string;
  periodSeries: readonly Readonly<Record<string, number>>[];
  consecutivePeriods?: number;
}) {
  const latest = params.periodSeries[params.periodSeries.length - 1] ?? {};
  const single = evaluateSafeKpiExpression(params.expression, latest);
  const streak = evaluateConsecutiveKpiPeriods(
    params.expression,
    params.periodSeries,
    params.consecutivePeriods ?? 1,
  );
  return { latestEvaluation: single, ...streak };
}
