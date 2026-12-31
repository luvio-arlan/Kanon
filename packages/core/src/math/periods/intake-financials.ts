import { type IntakeMetric, invalidIntake } from "../../contracts/intel";
import type { SecAnnualFinancial } from "../../schemas/research";
import { extractManualNativeRow, manualGrossProfit } from "../models/manual-financials";

const FINANCIAL_FIELD_MAP: Readonly<Partial<Record<IntakeMetric, keyof SecAnnualFinancial>>> = {
  revenue: "revenue",
  gross_profit: "grossProfit",
  gross_margin: "grossMarginPct",
  operating_income: "operatingIncome",
  net_income: "netIncome",
  diluted_eps: "dilutedEps",
  free_cash_flow: "freeCashFlow",
  capex: "capex",
  cash: "cashAndEquiv",
  total_debt: "totalDebt",
};

function updateNative(
  merged: SecAnnualFinancial,
  prior: SecAnnualFinancial,
  field: keyof SecAnnualFinancial,
  native: number,
  currency: string,
  adr: number,
) {
  if (["revenue", "netIncome", "freeCashFlow", "dilutedEps"].includes(field)) {
    const { values } = extractManualNativeRow(prior, currency, adr);
    merged.nativeValues = { ...values, [field]: native };
  }
}
function updateDerived(merged: SecAnnualFinancial, field: keyof SecAnnualFinancial, value: number) {
  if (field === "grossMarginPct" && merged.revenue !== null)
    merged.grossProfit = manualGrossProfit(merged.revenue, value);
  if (
    merged.revenue !== null &&
    merged.revenue > 0 &&
    merged.grossProfit !== null &&
    (field === "revenue" || field === "grossProfit")
  ) {
    merged.grossMarginPct = Number(((merged.grossProfit / merged.revenue) * 100).toFixed(2));
  }
}
export function mergeAnnualRows(
  rows: readonly SecAnnualFinancial[],
  fiscalYear: string,
  metric: IntakeMetric,
  native: number,
  fx: number,
  adr: number,
  restricted: boolean,
  reportingCurrency: string,
): SecAnnualFinancial[] {
  const field = FINANCIAL_FIELD_MAP[metric];
  if (!field) {
    invalidIntake("UNSUPPORTED_FINANCIAL_METRIC", `指标 ${metric} 无法映射。`);
  }
  const blank: SecAnnualFinancial = {
    fiscalYear,
    revenue: null,
    grossProfit: null,
    grossMarginPct: null,
    netIncome: null,
    operatingCashFlow: null,
    capex: null,
    freeCashFlow: null,
    dilutedEps: null,
  };
  const next = [...rows];
  const idx = next.findIndex((r) => r.fiscalYear === fiscalYear);
  const prior = next[idx] ?? blank;
  const usd = native * fx;
  const value =
    field === "grossMarginPct"
      ? native
      : field === "dilutedEps"
        ? Number((usd * adr).toFixed(2))
        : usd;
  const merged: SecAnnualFinancial = { ...prior, [field]: value };
  if (restricted) merged.localOnly = true;
  updateDerived(merged, field, value);
  updateNative(merged, prior, field, native, reportingCurrency, adr);
  if (idx >= 0) next[idx] = merged;
  else next.push(merged);
  return next.sort((a, b) => a.fiscalYear.localeCompare(b.fiscalYear));
}

export function annualFacts(row: SecAnnualFinancial | undefined) {
  if (!row) return [];
  return Object.values(FINANCIAL_FIELD_MAP).flatMap((field) => {
    const value = row[field];
    if (typeof value !== "number") return [];
    const metric = field.charAt(0).toUpperCase() + field.slice(1);
    const valueFormatted = field === "grossMarginPct" ? `${value}%` : `USD ${value}`;
    return [
      {
        metric,
        label: metric,
        valueFormatted,
        period: row.fiscalYear,
        sourceTag: `manual:${metric}`,
      },
    ];
  });
}
