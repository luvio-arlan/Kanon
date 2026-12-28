const DAY_MS = 86_400_000;

export function daysBetweenDates(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  return Math.floor((to - from) / DAY_MS);
}

export function calendarKey(iso: string): number {
  return Number(iso.slice(0, 10).replaceAll("-", ""));
}
