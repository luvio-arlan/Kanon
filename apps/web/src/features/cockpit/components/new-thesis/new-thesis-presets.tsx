"use client";

import { cn } from "@kanon/ui";
import Link from "next/link";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { INSTITUTIONAL_THESIS_PRESETS, type NewThesisDraft } from "../../lib/cockpit-api";

export interface TrackedTickerRef {
  id: string;
  ticker: string;
}

const CHIP =
  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-control border pl-1.5 pr-3 text-xs transition-[background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 active:bg-muted";

function PresetChipBody({ preset, note }: { preset: NewThesisDraft; note: string }) {
  return (
    <>
      <CompanyMark ticker={preset.ticker} size={22} />
      <span className="font-medium">{preset.companyName}</span>
      <span className="text-ink-muted">{note}</span>
    </>
  );
}

export function PresetQuickPickRow(p: {
  activeTicker: string;
  tracked: readonly TrackedTickerRef[];
  onPick: (preset: NewThesisDraft) => void;
}) {
  const trackedByTicker = new Map(p.tracked.map((t) => [t.ticker.toUpperCase(), t.id]));
  return (
    <div className="mb-5 border-b border-hairline pb-5">
      <div className="mb-2.5 text-xs font-medium text-ink-secondary">快速选择</div>
      <div className="flex flex-wrap gap-2">
        {INSTITUTIONAL_THESIS_PRESETS.map((preset) => {
          const trackedId = trackedByTicker.get(preset.ticker);
          if (trackedId) {
            return (
              <Link
                key={preset.ticker}
                href={`/thesis/${trackedId}`}
                className={cn(
                  CHIP,
                  "border-hairline bg-muted/50 text-ink-secondary hover:text-ink-primary",
                )}
              >
                <PresetChipBody preset={preset} note="已跟踪" />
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
              className={cn(
                CHIP,
                active
                  ? "border-strong bg-titanium text-ink-primary shadow-pill-active"
                  : "border-hairline bg-surface text-ink-secondary hover:border-strong hover:text-ink-primary hover:shadow-button",
              )}
            >
              <PresetChipBody preset={preset} note={preset.ticker} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
