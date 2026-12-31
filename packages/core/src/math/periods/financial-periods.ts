import { parseFinancialPeriod } from "./period-label";

export { parseFinancialPeriod, previousFinancialPeriod } from "./period-label";

import type {
  SecAnnualFinancial,
  SecQuarterlyFinancial,
  SecSnapshot,
} from "../../schemas/v4-extensions";

type Frequency = "annual" | "quarter";
type Series = Pick<SecSnapshot, "annuals" | "quarterlies">;
type Row = SecAnnualFinancial | SecQuarterlyFinancial;

function entry(row: Row) {
  const annual = "fiscalYear" in row;
  const period = parseFinancialPeriod(annual ? row.fiscalYear : row.periodLabel);
  if (!period || Boolean(period.q) === annual) return null;
  return { ...period, end: annual ? row.periodEndDate : row.endDate, row };
}

export function financialPeriods(sec: Series, frequency: Frequency) {
  const rows = frequency === "annual" ? sec.annuals : sec.quarterlies;
  const periods = rows.map(entry).filter((p) => p !== null);
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const p of periods) {
    if (seen.has(p.label)) duplicates.add(p.label);
    seen.add(p.label);
  }
  return periods.filter((p) => !duplicates.has(p.label)).sort((a, b) => a.index - b.index);
}

export function financialPeriodPair(sec: Series, from: string, to: string) {
  const a = parseFinancialPeriod(from);
  const b = parseFinancialPeriod(to);
  if (!a || !b || a.basis !== b.basis || Boolean(a.q) !== Boolean(b.q) || a.index >= b.index)
    return null;
  const periods = financialPeriods(sec, a.q ? "quarter" : "annual");
  const start = periods.find((p) => p.label === a.label);
  const end = periods.find((p) => p.label === b.label);
  if (!start || !end || (start.end && end.end && start.end >= end.end)) return null;
  return { start, end };
}

export function restrictedFinancials(snapshot?: Pick<SecSnapshot, "annuals"> | null): boolean {
  return snapshot?.annuals.some((row) => row.localOnly) ?? false;
}
