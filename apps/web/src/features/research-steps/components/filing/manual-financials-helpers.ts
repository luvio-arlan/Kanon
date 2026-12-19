import {
  extractManualNativeRow,
  fiscalYearForDate,
  lastCompletedFiscalYear,
  parseFiscalYearLabel,
  type ReportingCurrency,
  type SecAnnualFinancial,
} from "@kanon/core";
import { numberFieldValue } from "../../../../shared/lib/input-values";

export const CURRENCY_FX: Record<ReportingCurrency, number> = {
  USD: 1,
  HKD: 0.128,
  CNY: 0.138,
  EUR: 1.08,
  TWD: 0.031,
  JPY: 0.0066,
  GBP: 1.27,
  CHF: 1.13,
  CAD: 0.72,
  DKK: 0.145,
  KRW: 0.00072,
};

export const CURRENCIES = Object.keys(CURRENCY_FX) as ReportingCurrency[];

export interface ManualRowDraft {
  id: string;
  fiscalYear: string;
  revenueB: string;
  grossMarginPct: string;
  netIncomeB: string;
  fcfB: string;
  eps: string;
  dilutedSharesM: string;
  needsLegacyReview?: boolean;
}

function display(value: number | null | undefined, unit = 1) {
  return value == null ? "" : String(value / unit);
}

export function toManualRowDraft(
  row: SecAnnualFinancial,
  idx: number,
  reportingCurrency: string,
): ManualRowDraft {
  const { values, status } = extractManualNativeRow(row, reportingCurrency);
  return {
    id: `row-${row.fiscalYear}-${idx}`,
    fiscalYear: row.fiscalYear,
    needsLegacyReview: status === "legacy_converted_review_required",
    revenueB: display(values?.revenue, 1e9),
    netIncomeB: display(values?.netIncome, 1e9),
    grossMarginPct: values ? display(row.grossMarginPct) : "",
    fcfB: display(values?.freeCashFlow, 1e9),
    eps: display(values?.dilutedEps),
    dilutedSharesM: values ? display(values.dilutedShares ?? row.dilutedShares, 1e6) : "",
  };
}

export function createEmptyManualRow(
  existing: readonly Pick<ManualRowDraft, "fiscalYear">[],
  fyEndMonth: number,
  now: Date = new Date(),
): ManualRowDraft {
  const years = existing
    .map((row) => parseFiscalYearLabel(row.fiscalYear))
    .filter((y): y is number => y !== null);
  const nextYear = years.length > 0 ? Math.max(...years) + 1 : fiscalYearForDate(now, fyEndMonth);
  return {
    id: `new-${now.getTime()}`,
    fiscalYear: `FY${nextYear}`,
    revenueB: "",
    grossMarginPct: "",
    netIncomeB: "",
    fcfB: "",
    eps: "",
    dilutedSharesM: "",
  };
}

export function createDefaultManualRows(
  fyEndMonth: number,
  now: Date = new Date(),
): ManualRowDraft[] {
  const yr = lastCompletedFiscalYear(now, fyEndMonth);
  return [yr - 2, yr - 1, yr].map((y) => ({
    id: `def-${y}`,
    fiscalYear: `FY${y}`,
    revenueB: "",
    grossMarginPct: "",
    netIncomeB: "",
    fcfB: "",
    eps: "",
    dilutedSharesM: "",
  }));
}

export function parseOptionalFiniteNumber(raw: string): number | null {
  const value = numberFieldValue(raw);
  return raw.trim() && Number.isFinite(value) ? value : null;
}

function parseScaled(raw: string, scale: number) {
  const value = parseOptionalFiniteNumber(raw);
  return value === null || !Number.isFinite(value * scale) ? null : value * scale;
}

export function parseManualRowToNativeAnnual(row: ManualRowDraft): SecAnnualFinancial | null {
  const revenue = parseScaled(row.revenueB, 1e9);
  const netIncome = parseScaled(row.netIncomeB, 1e9);
  const freeCashFlow = parseScaled(row.fcfB, 1e9);
  const dilutedEps = parseOptionalFiniteNumber(row.eps);
  const margin = parseOptionalFiniteNumber(row.grossMarginPct);
  const grossMarginPct = margin !== null && margin >= 0 && margin <= 100 ? margin : null;
  const shares = parseScaled(row.dilutedSharesM, 1e6);
  const dilutedShares = shares !== null && shares > 0 ? shares : null;
  if (
    !row.fiscalYear.trim() ||
    [revenue, netIncome, freeCashFlow, dilutedEps, grossMarginPct, dilutedShares].every(
      (v) => v === null,
    )
  )
    return null;
  return {
    fiscalYear: row.fiscalYear.trim(),
    revenue,
    grossMarginPct,
    netIncome,
    freeCashFlow,
    dilutedEps,
    dilutedShares,
    grossProfit: null,
    operatingCashFlow: null,
    capex: null,
  };
}
