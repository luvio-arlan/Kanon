import { formatPct } from "@kanon/core";
import { formatMoney } from "@kanon/ui";

export function formatRevisionUsd(value: number): string {
  return formatMoney(value, "USD", { maximumFractionDigits: 1 });
}

export function formatDeltaPct(before: number, after: number): string {
  if (before === 0) return "—";
  return formatPct(((after - before) / before) * 100, 1, { signed: true });
}
