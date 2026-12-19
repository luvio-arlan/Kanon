const CALENDAR_FY_END_MONTH = 12;

export function parseFiscalYearLabel(label: string): number | null {
  const match = /(?:FY)?\s*(\d{4})/i.exec(label.trim());
  return match ? Number(match[1]) : null;
}

export function inferFiscalYearEndMonth(
  annuals: ReadonlyArray<{ fiscalYear: string; periodEndDate?: string }>,
): number {
  const latest = annuals
    .filter((row) => row.periodEndDate && /^\d{4}-\d{2}-\d{2}/.test(row.periodEndDate))
    .reduce<{ year: number; month: number } | null>((best, row) => {
      const year = parseFiscalYearLabel(row.fiscalYear) ?? 0;
      const month = Number(row.periodEndDate?.slice(5, 7));
      return !best || year > best.year ? { year, month } : best;
    }, null);
  return latest && latest.month >= 1 && latest.month <= 12 ? latest.month : CALENDAR_FY_END_MONTH;
}

export function fiscalYearForDate(date: Date, fyEndMonth: number = CALENDAR_FY_END_MONTH): number {
  const month = date.getMonth() + 1;
  return month > fyEndMonth ? date.getFullYear() + 1 : date.getFullYear();
}

export function lastCompletedFiscalYear(
  date: Date,
  fyEndMonth: number = CALENDAR_FY_END_MONTH,
): number {
  return fiscalYearForDate(date, fyEndMonth) - 1;
}
