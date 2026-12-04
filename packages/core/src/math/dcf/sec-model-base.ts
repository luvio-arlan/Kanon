import type { SecAnnualFinancial } from "../../schemas/research";

export function extractHonestSecBase(annuals: readonly SecAnnualFinancial[]) {
  const latest = annuals.at(-1);
  if (
    !latest ||
    latest.revenue == null ||
    latest.revenue <= 0 ||
    latest.dilutedShares == null ||
    latest.dilutedShares <= 0
  )
    return null;
  const base = {
    fiscalYear: latest.fiscalYear,
    periodEndDate: latest.periodEndDate ?? null,
    revB: latest.revenue / 1e9,
    sharesM: latest.dilutedShares / 1e6,
  };
  const cashB =
    latest.cashAndEquiv != null && Number.isFinite(latest.cashAndEquiv) && latest.cashAndEquiv >= 0
      ? latest.cashAndEquiv / 1e9
      : null;
  const debtB =
    latest.totalDebt != null && Number.isFinite(latest.totalDebt) && latest.totalDebt >= 0
      ? latest.totalDebt / 1e9
      : null;
  if (cashB === null || debtB === null)
    return { ...base, cashB, debtB, balanceSheetComplete: false as const };
  return { ...base, cashB, debtB, balanceSheetComplete: true as const };
}
