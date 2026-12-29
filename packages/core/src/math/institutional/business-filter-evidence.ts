import type { BusinessFilter, SecAnnualFinancial } from "../../schemas/research";
import { formatPct } from "../display/display-format";
import { analyzeSecQuality } from "../sec-analytics";

export type EvidenceCheckedKey = "pricingPower" | "capitalReturn";

export interface BusinessFilterConflict {
  key: EvidenceCheckedKey;
  message: string;
}

const LOW_FCF_CONVERSION_PCT = 50;
const MARGIN_EROSION_BPS = -500;

function negativeMarginYear(annuals: readonly SecAnnualFinancial[]): SecAnnualFinancial | null {
  return (
    annuals.find((row) => typeof row.grossMarginPct === "number" && row.grossMarginPct < 0) ?? null
  );
}

function pricingPowerConflict(
  annuals: readonly SecAnnualFinancial[],
  span: string,
  deltaBps: number | null,
): string | null {
  const negative = negativeMarginYear(annuals);
  if (negative?.grossMarginPct != null) {
    return `${negative.fiscalYear} 毛利率为 ${negative.grossMarginPct.toFixed(1)}%，低谷期未能守住毛利。`;
  }
  if (deltaBps !== null && deltaBps <= MARGIN_EROSION_BPS) {
    return `${span} 毛利率下降 ${(Math.abs(deltaBps) / 100).toFixed(1)} 个百分点。`;
  }
  return null;
}

export function detectBusinessFilterConflicts(
  filter: Pick<BusinessFilter, EvidenceCheckedKey>,
  annuals: readonly SecAnnualFinancial[],
): BusinessFilterConflict[] {
  const quality = analyzeSecQuality(annuals);
  if (!quality || annuals.length < 2) return [];
  const span = `${annuals[0]?.fiscalYear}–${quality.latestFiscalYear}`;
  const conflicts: BusinessFilterConflict[] = [];
  if (filter.pricingPower === "pass") {
    const message = pricingPowerConflict(annuals, span, quality.grossMarginDeltaBps);
    if (message) conflicts.push({ key: "pricingPower", message });
  }
  const fcf = quality.fcfConversionPct;
  if (filter.capitalReturn === "pass" && fcf !== null && fcf < LOW_FCF_CONVERSION_PCT) {
    conflicts.push({
      key: "capitalReturn",
      message: `${span} 累计自由现金流仅为净利润的 ${fcf.toFixed(1)}%，盈利尚未转化为现金。`,
    });
  }
  return conflicts;
}

export interface BusinessFilterFact {
  key: "recurringRevenue" | EvidenceCheckedKey;
  text: string;
}

function marginRangeText(annuals: readonly SecAnnualFinancial[]): string | null {
  const known = annuals.flatMap((row) => (row.grossMarginPct == null ? [] : [row.grossMarginPct]));
  if (known.length < 2) return null;
  const latest = known.at(-1) ?? 0;
  return `毛利率最低 ${formatPct(Math.min(...known))}，最近 ${formatPct(latest)}`;
}

export function describeBusinessFilterFacts(
  annuals: readonly SecAnnualFinancial[],
): BusinessFilterFact[] {
  const quality = analyzeSecQuality(annuals);
  if (!quality || annuals.length < 2) return [];
  const span = `${annuals[0]?.fiscalYear}–${quality.latestFiscalYear}`;
  const cashSpan = quality.fcfConversionPeriod ?? `${span} 累计`;
  const worst = annuals.reduce<number | null>((low, row, i) => {
    const before = annuals[i - 1]?.revenue;
    if (!before || before <= 0 || row.revenue == null) return low;
    const change = (row.revenue / before - 1) * 100;
    return low === null ? change : Math.min(low, change);
  }, null);
  const margin = marginRangeText(annuals);
  const facts: BusinessFilterFact[] = [];
  if (worst !== null)
    facts.push({
      key: "recurringRevenue",
      text: `${span} 营收同比最低 ${formatPct(worst, 1, { signed: true })}`,
    });
  if (margin) facts.push({ key: "pricingPower", text: `${span} ${margin}` });
  if (quality.fcfConversionPct !== null)
    facts.push({
      key: "capitalReturn",
      text: `${cashSpan}自由现金流为净利润的 ${formatPct(quality.fcfConversionPct)}`,
    });
  return facts;
}
