import type { BusinessFilter, SecAnnualFinancial } from "../../schemas/research";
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
