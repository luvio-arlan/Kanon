import type { SecAnnualFinancial } from "../schemas/research";
import { solveMauboussinImpliedCap } from "./dcf/reverse-dcf-cap";
import { analyzeSecForensics } from "./sec-forensics";
import { roundTo } from "./valuation-scenarios";

export {
  calculateEvOwnerFcfValuation,
  calculateTopDownEps,
  type EvOwnerFcfInput,
  type EvOwnerFcfResult,
  type TopDownEpsInput,
  type TopDownEpsResult,
} from "./models/ev-owner-fcf";

export function defaultReverseRonic(annuals: readonly SecAnnualFinancial[]) {
  const roic = analyzeSecForensics(annuals)?.roicPct;
  return roic != null && roic >= 40 ? 50 : 30;
}

export interface ReverseDcfInput {
  currentPrice: number;
  baseMetricPerShare: number;
  horizonYears: number;
  hurdleRatePct: number;
  terminalMultiple: number;
  historicalCagrPct?: number | null;
  ronicPct?: number | null;
}

export interface ReverseDcfResult {
  requiredCagrPct: number;
  historicalCagrPct: number | null;
  expectationsGapPct: number | null;
  impliedTerminalPrice: number;
  impliedReinvestmentRatePct: number | null;
  impliedCapYears: number;
  verdict: "underpriced" | "fair" | "demanding";
}

function presentValueAtGrowth(
  baseMetric: number,
  growthRate: number,
  discountRate: number,
  years: number,
  terminalMultiple: number,
  ronicRate: number | null,
): number {
  const reinvest = ronicRate && growthRate > 0 ? Math.min(0.85, growthRate / ronicRate) : 0;
  let pv = 0;
  let flow = baseMetric;
  for (let y = 1; y <= years; y += 1) {
    flow *= 1 + growthRate;
    pv += (flow * (1 - reinvest)) / (1 + discountRate) ** y;
  }
  return pv + (flow * terminalMultiple) / (1 + discountRate) ** years;
}

function classifyReverseDcfVerdict(
  requiredCagrPct: number,
  expectationsGapPct: number | null,
): ReverseDcfResult["verdict"] {
  if (expectationsGapPct !== null) {
    if (expectationsGapPct >= 5) return "underpriced";
    return expectationsGapPct <= -5 ? "demanding" : "fair";
  }
  if (requiredCagrPct <= 12) return "underpriced";
  return requiredCagrPct >= 25 ? "demanding" : "fair";
}

function solveImpliedGrowthRate(
  base: number,
  price: number,
  discount: number,
  years: number,
  terminalMult: number,
  ronicRate: number | null,
): number {
  const evalPv = (g: number) =>
    presentValueAtGrowth(base, g, discount, years, terminalMult, ronicRate);
  const flatValue = evalPv(0);
  if (flatValue === price) return 0;
  let low = price < flatValue ? -1 : 0;
  let high = price < flatValue ? 0 : 1;
  while (high > 0 && evalPv(high) < price && Number.isFinite(high)) high *= 2;
  for (let i = 0; i < 48; i += 1) {
    const mid = (low + high) / 2;
    if (evalPv(mid) < price) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export function calculateTrueReverseDcf(input: ReverseDcfInput): ReverseDcfResult {
  const price = Math.max(0.01, input.currentPrice);
  const base = input.baseMetricPerShare > 0 ? input.baseMetricPerShare : 0.05;
  const years = Math.min(15, Math.max(1, Math.round(input.horizonYears)));
  const discount = Math.max(0.03, input.hurdleRatePct / 100);
  const terminalMult = input.terminalMultiple > 0 ? input.terminalMultiple : 4;

  const ronicRate =
    typeof input.ronicPct === "number" && input.ronicPct >= 5 ? input.ronicPct / 100 : null;

  const requiredRate = solveImpliedGrowthRate(
    base,
    price,
    discount,
    years,
    terminalMult,
    ronicRate,
  );
  const requiredCagrPct = roundTo(requiredRate * 100, 1);
  const impliedTerminalPrice = roundTo(base * (1 + requiredRate) ** years * terminalMult, 1);
  const hist =
    typeof input.historicalCagrPct === "number" && Number.isFinite(input.historicalCagrPct)
      ? roundTo(input.historicalCagrPct, 1)
      : null;
  const expectationsGapPct = hist !== null ? roundTo(hist - requiredCagrPct, 1) : null;
  const impliedReinvestmentRatePct =
    ronicRate && requiredRate > 0
      ? roundTo(Math.min(85, (requiredRate / ronicRate) * 100), 1)
      : null;
  const capResult = solveMauboussinImpliedCap({
    currentValue: price,
    baseNopat: base,
    growthRatePct: requiredRate * 100,
    ronicPct: ronicRate ? ronicRate * 100 : Math.max(input.hurdleRatePct + 8, 22),
    waccPct: discount * 100,
  });
  const impliedCapYears = capResult.impliedCapYears;

  return {
    requiredCagrPct,
    historicalCagrPct: hist,
    expectationsGapPct,
    impliedTerminalPrice,
    impliedReinvestmentRatePct,
    impliedCapYears,
    verdict: classifyReverseDcfVerdict(requiredCagrPct, expectationsGapPct),
  };
}

export {
  calculateTsrDecomposition,
  type TsrDecompositionResult,
} from "./models/tsr-decomposition";
