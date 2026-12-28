import { formatPct } from "@kanon/core";
import { formatMoney } from "@kanon/ui";

export function formatRevisionMoney(value: number, currency: string): string {
  return formatMoney(value, currency, { maximumFractionDigits: 1 });
}

export function formatDeltaPct(before: number, after: number): string {
  if (before === 0) return "—";
  return formatPct(((after - before) / before) * 100, 1, { signed: true });
}
