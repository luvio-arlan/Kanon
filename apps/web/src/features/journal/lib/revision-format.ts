import { formatPct } from "@kanon/core";
import { formatTargetPrice } from "@kanon/ui";

export function formatRevisionMoney(value: number, currency: string): string {
  return formatTargetPrice(value, currency);
}

export function formatDeltaPct(before: number, after: number): string {
  if (before === 0) return "—";
  return formatPct(((after - before) / before) * 100, 1, { signed: true });
}
