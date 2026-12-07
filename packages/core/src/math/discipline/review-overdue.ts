import { type DisciplineSignal, quietSignal } from "./discipline-gate";

export const REVIEW_OVERDUE_DEFAULT_GRACE_DAYS = 14;
const EARNINGS_FORMS = new Set(["10-Q", "10-K", "20-F", "40-F"]);
const DAY_MS = 86_400_000;

export interface EarningsFilingRef {
  form: string;
  filingDate: string;
  accessionNumber: string;
}

export interface ReviewOverdueInput {
  ticker: string;
  filings: readonly EarningsFilingRef[];
  /** ISO date (YYYY-MM-DD) of the most recent quarterly review, or null when none exists. */
  lastReviewDate: string | null;
  today: string;
  graceDays: number;
  previousKey: string | null;
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.floor(
    (Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS,
  );
}

export function latestEarningsFiling(
  filings: readonly EarningsFilingRef[],
  today: string,
): EarningsFilingRef | null {
  let latest: EarningsFilingRef | null = null;
  for (const f of filings) {
    const date = f.filingDate.slice(0, 10);
    if (!EARNINGS_FORMS.has(f.form.toUpperCase()) || date > today) continue;
    if (!latest || date > latest.filingDate.slice(0, 10)) latest = f;
  }
  return latest;
}

/**
 * Overdue = latest 10-Q/10-K (or 20-F/40-F) filed more than `graceDays` ago with no quarterly review on
 * or after its filing date. Key = that filing's accession, so each earnings release alerts once.
 */
export function evaluateReviewOverdue(input: ReviewOverdueInput): DisciplineSignal {
  const filing = latestEarningsFiling(input.filings, input.today);
  if (!filing) return quietSignal(null);
  const filedOn = filing.filingDate.slice(0, 10);
  const elapsed = daysBetween(filedOn, input.today);
  const reviewed = input.lastReviewDate !== null && input.lastReviewDate >= filedOn;
  if (reviewed || elapsed <= input.graceDays) return quietSignal(null);
  const key = filing.accessionNumber;
  if (input.previousKey === key) return quietSignal(key);
  return {
    key,
    fire: true,
    severity: "warn",
    title: `${input.ticker} 季度复盘逾期 ${elapsed - input.graceDays} 天`,
    body: `${filing.form} 于 ${filedOn} 发布，已过 ${elapsed} 天，此后尚无季度复盘。`,
  };
}
