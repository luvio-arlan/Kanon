import type {
  SecAnnualFinancial,
  UpsertManualSecSnapshotSchema,
} from "../../schemas/v4-extensions";
import { roundTo } from "../valuation-scenarios";

function nativeValuesOf(row: SecAnnualFinancial) {
  const { revenue, netIncome, freeCashFlow, dilutedEps, dilutedShares } = row;
  return {
    revenue,
    netIncome,
    freeCashFlow,
    dilutedEps,
    dilutedShares:
      dilutedShares != null && Number.isFinite(dilutedShares) && dilutedShares > 0
        ? dilutedShares
        : null,
  };
}

const nativeFields = [
  "revenue",
  "netIncome",
  "freeCashFlow",
  "dilutedEps",
  "dilutedShares",
] as const;

export function extractManualNativeRow(
  row: SecAnnualFinancial,
  reportingCurrency: string,
  adr = 1,
) {
  const sameUnits = reportingCurrency === "USD" && adr === 1;
  const values = row.nativeValues ?? (sameUnits ? nativeValuesOf(row) : null);
  const incomplete = nativeFields.some((key) => row[key] != null && values?.[key] == null);
  return {
    status:
      !values || incomplete ? ("legacy_converted_review_required" as const) : ("exact" as const),
    values,
  };
}

export function manualGrossProfit(revenue: number | null | undefined, margin: number | null) {
  return revenue != null && margin !== null ? revenue * (margin / 100) : null;
}

export function normalizeManualAnnualsForStorage({
  annuals,
  fxToUsd,
  adrRatio,
  valueBasis,
}: Omit<
  ReturnType<typeof UpsertManualSecSnapshotSchema.parse>,
  "entityName"
>): SecAnnualFinancial[] {
  const usd = (value: number | null) => (value === null ? null : value * fxToUsd);
  return annuals
    .map((row) => {
      if (valueBasis === "usd") return row;
      const nativeValues = nativeValuesOf(row);
      const revenue = usd(row.revenue);
      return {
        ...row,
        nativeValues,
        revenue,
        grossProfit: manualGrossProfit(revenue, row.grossMarginPct),
        netIncome: usd(row.netIncome),
        freeCashFlow: usd(row.freeCashFlow),
        dilutedEps:
          row.dilutedEps === null ? null : roundTo(row.dilutedEps * fxToUsd * adrRatio, 2),
        dilutedShares:
          nativeValues.dilutedShares === null ? null : nativeValues.dilutedShares / adrRatio,
        operatingCashFlow: usd(row.operatingCashFlow ?? null),
        capex: usd(row.capex ?? null),
      };
    })
    .sort((a, b) => a.fiscalYear.localeCompare(b.fiscalYear));
}
