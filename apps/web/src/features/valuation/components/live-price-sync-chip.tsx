"use client";

import { formatPct } from "@kanon/core";
import { formatMoney, Tooltip } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";

const LIVE_DRIFT_THRESHOLD = 0.0025;

export function hasLiveDrift(
  currentPrice: number,
  livePrice: number | null | undefined,
): livePrice is number {
  if (typeof livePrice !== "number" || !Number.isFinite(livePrice) || livePrice <= 0) return false;
  return Math.abs(livePrice - currentPrice) / currentPrice > LIVE_DRIFT_THRESHOLD;
}

export function LivePriceSyncChip({
  currentPrice,
  livePrice,
  currency = "USD",
  onPrice,
}: {
  currentPrice: number;
  livePrice: number;
  currency?: string;
  onPrice: (next: number) => void;
}) {
  const driftPct = ((livePrice - currentPrice) / currentPrice) * 100;
  const next = Math.round(livePrice * 100) / 100;
  return (
    <Tooltip content="把参考价对齐到实时行情，估值、赔率和买点会随之重算">
      <button
        type="button"
        onClick={() => onPrice(next)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-strong/70 bg-surface px-2.5 py-1 font-figure text-xs tabular-nums text-ink-primary shadow-button transition-colors duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral/40"
      >
        <IconRefresh size={12} stroke={1.5} aria-hidden="true" className="text-accent-coral" />
        <span>
          实时 {formatMoney(next, currency)}（{formatPct(driftPct, 1, { signed: true })}）· 采用
        </span>
      </button>
    </Tooltip>
  );
}
