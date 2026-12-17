"use client";

import Link from "next/link";
import { INSTITUTIONAL_THESIS_PRESETS, type NewThesisDraft } from "../../lib/cockpit-api";

export interface TrackedTickerRef {
  id: string;
  ticker: string;
}

const CHIP =
  "inline-flex min-h-8 cursor-pointer items-center rounded-control border px-3 py-1.5 font-mono text-xs transition-[background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 active:bg-muted";

export function PresetQuickPickRow(p: {
  activeTicker: string;
  tracked: readonly TrackedTickerRef[];
  onPick: (preset: NewThesisDraft) => void;
}) {
  const trackedByTicker = new Map(p.tracked.map((t) => [t.ticker.toUpperCase(), t.id]));
  return (
    <div className="mb-4 border-b border-hairline pb-4">
      <div className="mb-2.5 text-xs font-medium text-ink-muted">常用样本</div>
      <div className="flex flex-wrap gap-2">
        {INSTITUTIONAL_THESIS_PRESETS.map((preset) => {
          const trackedId = trackedByTicker.get(preset.ticker);
          if (trackedId) {
            return (
              <Link
                key={preset.ticker}
                href={`/thesis/${trackedId}`}
                className={`${CHIP} border-hairline bg-muted/50 text-ink-muted hover:text-ink-primary`}
              >
                {preset.ticker} · 已跟踪 →
              </Link>
            );
          }
          const active = p.activeTicker === preset.ticker;
          return (
            <button
              key={preset.ticker}
              type="button"
              aria-pressed={active}
              onClick={() => p.onPick(preset)}
              className={`${CHIP} ${
                active
                  ? "border-strong bg-titanium font-semibold text-ink-primary shadow-pill-active"
                  : "border-hairline bg-surface text-ink-secondary hover:border-strong hover:text-ink-primary hover:shadow-button"
              }`}
            >
              {preset.ticker} · {preset.companyName}
            </button>
          );
        })}
      </div>
    </div>
  );
}
