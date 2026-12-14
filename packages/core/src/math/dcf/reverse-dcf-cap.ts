import { roundTo } from "../valuation-scenarios";

export interface MauboussinCapInput {
  currentValue: number;
  baseNopat: number;
  growthRatePct: number;
  ronicPct: number;
  waccPct: number;
  maxCapYears?: number;
}

export interface MauboussinCapResult {
  impliedCapYears: number;
  steadyStateValue: number;
  pvOfGrowthOptions: number;
  pvgoSharePct: number;
  exceedsMaxCap: boolean;
}

export function evaluateValueAtCapYears(
  baseNopat: number,
  g: number,
  ronic: number,
  wacc: number,
  capYears: number,
): number {
  const steadyStateValue = baseNopat / wacc;
  if (g <= 0 || ronic <= 0 || capYears <= 0) return steadyStateValue;
  const annualInvestment = (baseNopat * g) / ronic;
  const firstYearGrowthValue = annualInvestment * ((ronic - wacc) / wacc);
  const logRatio = Math.log1p(g) - Math.log1p(wacc);
  const discountedPeriods =
    logRatio === 0 ? capYears : Math.expm1(capYears * logRatio) / Math.expm1(logRatio);
  return steadyStateValue + firstYearGrowthValue * discountedPeriods;
}

export function solveMauboussinImpliedCap(input: MauboussinCapInput): MauboussinCapResult {
  const wacc = Math.max(0.02, input.waccPct / 100);
  const g = input.growthRatePct / 100;
  const ronic = Math.max(0.01, input.ronicPct / 100);
  const maxYears = Math.max(5, Math.min(40, input.maxCapYears ?? 30));

  const steadyStateValue = Math.max(0, input.baseNopat / wacc);
  const pvOfGrowthOptions = input.currentValue - steadyStateValue;
  const pvgoSharePct =
    input.currentValue > 0 ? roundTo((pvOfGrowthOptions / input.currentValue) * 100, 1) : 0;

  if (pvOfGrowthOptions <= 0 || g <= 0 || ronic <= wacc) {
    return {
      impliedCapYears: 0,
      steadyStateValue: roundTo(steadyStateValue, 2),
      pvOfGrowthOptions: roundTo(pvOfGrowthOptions, 2),
      pvgoSharePct,
      exceedsMaxCap: false,
    };
  }

  const maxVal = evaluateValueAtCapYears(input.baseNopat, g, ronic, wacc, maxYears);
  if (maxVal < input.currentValue) {
    return {
      impliedCapYears: maxYears,
      steadyStateValue: roundTo(steadyStateValue, 2),
      pvOfGrowthOptions: roundTo(pvOfGrowthOptions, 2),
      pvgoSharePct,
      exceedsMaxCap: true,
    };
  }

  let lo = 0;
  let hi = maxYears;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (evaluateValueAtCapYears(input.baseNopat, g, ronic, wacc, mid) < input.currentValue) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return {
    impliedCapYears: roundTo((lo + hi) / 2, 1),
    steadyStateValue: roundTo(steadyStateValue, 2),
    pvOfGrowthOptions: roundTo(pvOfGrowthOptions, 2),
    pvgoSharePct,
    exceedsMaxCap: false,
  };
}
