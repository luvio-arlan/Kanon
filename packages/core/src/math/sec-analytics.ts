import { resolveThesisCurrency } from "../contracts/intel/primitives";
import type { SecAnnualFinancial } from "../schemas/research";
import { roundTo } from "./valuation-scenarios";

export type SecQualityGrade = "compounder" | "cyclical" | "capital_intensive" | "watch";

export interface SecQualitySummary {
  yearsCovered: number;
  latestFiscalYear: string;
  latestEps: number | null;
  revenueCagrPct: number | null;
  epsCagrPct: number | null;
  epsPeriod: string | null;
  avgGrossMarginPct: number | null;
  latestGrossMarginPct: number | null;
  grossMarginDeltaBps: number | null;
  fcfConversionPct: number | null;
  fcfConversionPeriod: string | null;
  capexIntensityPct: number | null;
  qualityGrade: SecQualityGrade;
  qualityLabel: string;
}

function parseFyNumber(label: string): number | null {
  const n = Number(label.replace(/[^0-9]/g, ""));
  return Number.isFinite(n) && n >= 1900 && n <= 2200 ? n : null;
}

function annualGrowth(annuals: readonly SecAnnualFinancial[], metric: "revenue" | "dilutedEps") {
  const first = annuals[0];
  const last = annuals.at(-1);
  if (!first || !last || annuals.some((a) => a[metric] == null || a[metric] <= 0)) return null;
  const start = first[metric];
  const end = last[metric];
  if (start == null || end == null) return null;
  const from = parseFyNumber(first.fiscalYear);
  const to = parseFyNumber(last.fiscalYear);
  if (!from || !to || to <= from) return null;
  return roundTo(((end / start) ** (1 / (to - from)) - 1) * 100, 1);
}

function computeMarginStats(annuals: readonly SecAnnualFinancial[]) {
  const margins = annuals
    .map((row) => row.grossMarginPct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (margins.length === 0) {
    return { avg: null, latest: null, deltaBps: null };
  }
  const avg = roundTo(margins.reduce((s, v) => s + v, 0) / margins.length, 1);
  const latest = margins[margins.length - 1] ?? null;
  const first = margins[0] ?? null;
  const deltaBps =
    margins.length >= 2 && latest !== null && first !== null
      ? Math.round((latest - first) * 100)
      : null;
  return { avg, latest: annuals.at(-1)?.grossMarginPct ?? null, deltaBps };
}

function computeCashMetrics(annuals: readonly SecAnnualFinancial[]) {
  const latest = annuals[annuals.length - 1];
  const capexIntensityPct =
    latest?.revenue && latest.revenue > 0 && latest.capex !== null
      ? roundTo((Math.abs(latest.capex) / latest.revenue) * 100, 1)
      : null;

  const validPairs = annuals.filter((row) => row.freeCashFlow !== null && row.netIncome !== null);
  const totalNi = validPairs.reduce((sum, row) => sum + (row.netIncome ?? 0), 0);
  const totalFcf = validPairs.reduce((sum, row) => sum + (row.freeCashFlow ?? 0), 0);

  if (totalNi > 0) {
    const first = validPairs[0]?.fiscalYear;
    const last = validPairs.at(-1)?.fiscalYear;
    return {
      fcfConversionPct: roundTo((totalFcf / totalNi) * 100, 1),
      fcfConversionPeriod: first === last ? (last ?? null) : `${first}–${last} 累计`,
      capexIntensityPct,
    };
  }
  if (latest?.netIncome && latest.netIncome > 0 && latest.freeCashFlow !== null) {
    return {
      fcfConversionPct: roundTo((latest.freeCashFlow / latest.netIncome) * 100, 1),
      fcfConversionPeriod: latest.fiscalYear,
      capexIntensityPct,
    };
  }
  return { fcfConversionPct: null, fcfConversionPeriod: null, capexIntensityPct };
}

function classifyQuality(params: {
  avgMargin: number | null;
  fcfConversion: number | null;
  capexIntensity: number | null;
  hasNegativeNetIncome: boolean;
  hasUnknownNetIncome: boolean;
}): { grade: SecQualityGrade; label: string } {
  const { avgMargin, fcfConversion, capexIntensity, hasNegativeNetIncome } = params;
  if (
    !hasNegativeNetIncome &&
    !params.hasUnknownNetIncome &&
    (avgMargin ?? 0) >= 45 &&
    (fcfConversion ?? 0) >= 70 &&
    (capexIntensity ?? 100) <= 20
  ) {
    return { grade: "compounder", label: "高现金流复利" };
  }
  if ((capexIntensity ?? 0) >= 25) {
    return { grade: "capital_intensive", label: "重资本扩产期" };
  }
  if (hasNegativeNetIncome) {
    return { grade: "cyclical", label: "强周期波动" };
  }
  return { grade: "watch", label: "稳健待观察" };
}

export function analyzeSecQuality(
  annuals: readonly SecAnnualFinancial[],
): SecQualitySummary | null {
  if (annuals.length === 0) return null;
  const latest = annuals[annuals.length - 1];
  if (!latest) return null;

  const epsCagrPct = annualGrowth(annuals, "dilutedEps");
  const margins = computeMarginStats(annuals);
  const cash = computeCashMetrics(annuals);
  const hasNegativeNetIncome = annuals.some((row) => (row.netIncome ?? 0) < 0);
  const { grade, label } = classifyQuality({
    avgMargin: margins.avg,
    fcfConversion: cash.fcfConversionPct,
    capexIntensity: cash.capexIntensityPct,
    hasNegativeNetIncome,
    hasUnknownNetIncome: annuals.some((row) => row.netIncome === null),
  });

  return {
    yearsCovered: annuals.length,
    latestFiscalYear: latest.fiscalYear,
    latestEps: latest.dilutedEps,
    revenueCagrPct: annualGrowth(annuals, "revenue"),
    epsCagrPct,
    epsPeriod: epsCagrPct === null ? null : `${annuals[0]?.fiscalYear}–${latest.fiscalYear}`,
    avgGrossMarginPct: margins.avg,
    latestGrossMarginPct: margins.latest,
    grossMarginDeltaBps: margins.deltaBps,
    fcfConversionPct: cash.fcfConversionPct,
    fcfConversionPeriod: cash.fcfConversionPeriod,
    capexIntensityPct: cash.capexIntensityPct,
    qualityGrade: grade,
    qualityLabel: label,
  };
}

function missingValuationEps(currency: string, latest?: SecAnnualFinancial) {
  if (currency !== "USD" && latest?.dilutedEps == null)
    return `缺少与股价同币种的 ${currency} 原始每股收益`;
  return latest ? "缺少正值的最近财年每股收益" : "暂缺正值每股收益";
}

export function valuationEps(
  ticker: string,
  snapshot?: { annuals: readonly SecAnnualFinancial[]; reportingCurrency?: string } | null,
) {
  const currency = resolveThesisCurrency({ ticker });
  const source = snapshot?.annuals ?? [];
  const native = snapshot?.reportingCurrency?.trim().toUpperCase() === currency;
  const rows =
    currency === "USD"
      ? source
      : source.map((row) => ({
          ...row,
          dilutedEps: native ? (row.nativeValues?.dilutedEps ?? null) : null,
        }));
  const latest = rows.at(-1);
  const raw = latest?.dilutedEps;
  const value = raw != null && Number.isFinite(raw) && raw > 0 ? raw : null;
  const reason = value === null ? missingValuationEps(currency, latest) : null;
  const epsCagrPct = annualGrowth(rows, "dilutedEps");
  const fiscalYear = latest?.fiscalYear ?? null;
  const epsPeriod = epsCagrPct === null ? null : `${rows[0]?.fiscalYear}–${fiscalYear}`;
  return { currency, value, reason, fiscalYear, epsCagrPct, epsPeriod };
}
