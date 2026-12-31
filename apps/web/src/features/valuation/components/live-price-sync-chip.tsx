"use client";

import {
  effectiveQuoteBasis,
  formatPct,
  MARKET_PROVIDER_LICENSES,
  type MarketQuoteSnapshot,
  roundTo,
} from "@kanon/core";
import { formatQuotePrice } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import { useId } from "react";
import { quoteStamp } from "@/shared/lib/fetch-market-quotes";

const LIVE_DRIFT_THRESHOLD = 0.0025;

export function hasLiveDrift(currentPrice: number, livePrice: number): boolean {
  const next = roundTo(livePrice, 2);
  return (
    currentPrice > 0 &&
    next > 0 &&
    Math.abs(next - currentPrice) / currentPrice > LIVE_DRIFT_THRESHOLD
  );
}

export function LivePriceSyncChip({
  currentPrice,
  quote,
  currency = "USD",
  onPrice,
}: {
  currentPrice: number;
  quote: MarketQuoteSnapshot;
  currency?: string;
  onPrice: (next: number) => void;
}) {
  const id = useId();
  const next = roundTo(quote.effectivePrice, 2);
  const driftPct = ((next - currentPrice) / currentPrice) * 100;
  const source = MARKET_PROVIDER_LICENSES[quote.source].displayName;
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <button
        type="button"
        aria-describedby={id}
        onClick={() => onPrice(next)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-strong/70 bg-surface px-2.5 py-1 font-figure text-xs tabular-nums text-ink-primary shadow-button transition-colors duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral/40"
      >
        <IconRefresh size={12} stroke={1.5} aria-hidden="true" className="text-accent-coral" />
        <span>
          采用{effectiveQuoteBasis(quote).label} {formatQuotePrice(next, currency)}（
          {formatPct(driftPct, 1, { signed: true })}）
        </span>
      </button>
      <span id={id} className="text-xs text-ink-muted tabular-nums">
        {source} · {quoteStamp(quote)}
        <span className="sr-only">。变动相对模型参考价。采用后将更新模型参考价并重新计算。</span>
      </span>
    </div>
  );
}
