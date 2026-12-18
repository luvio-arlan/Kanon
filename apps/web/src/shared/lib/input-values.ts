function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function localDayOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function localToday(): string {
  return localDayOf(new Date());
}

export function localDayShiftedByYears(years: number, from: Date = new Date()): string {
  const target = new Date(from.getFullYear() + years, from.getMonth(), 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(from.getDate(), lastDay));
  return localDayOf(target);
}

export function calendarQuarterLabel(date: Date = new Date()): string {
  return `CY${String(date.getFullYear()).slice(-2)} Q${Math.floor(date.getMonth() / 3) + 1}`;
}

export type NumberFieldResult = { ok: true; value: number } | { ok: false };

export function parseNumberField(
  raw: string,
  bounds: { min?: number; max?: number } = {},
): NumberFieldResult {
  if (!raw.trim()) return { ok: false };
  const value = Number(raw);
  if (!Number.isFinite(value)) return { ok: false };
  if (bounds.min !== undefined && value < bounds.min) return { ok: false };
  if (bounds.max !== undefined && value > bounds.max) return { ok: false };
  return { ok: true, value };
}
