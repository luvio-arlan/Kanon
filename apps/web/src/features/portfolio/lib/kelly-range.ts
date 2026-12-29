export function formatKellyRange(minPct: number, maxPct: number | null): string {
  if (maxPct === null) return "—";
  return minPct === maxPct ? `${maxPct}%` : `${minPct}%–${maxPct}%`;
}
