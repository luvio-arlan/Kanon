"use client";

import type { PortfolioAnalytics } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Tooltip } from "@kanon/ui";
import { IconChevronRight } from "@tabler/icons-react";

export interface QuoteFreshness {
  fetchedAt: string | null;
  settled: boolean;
  unavailable: boolean;
}

function TelemetryLink(p: { label: string; hint: string; tone: string; onClick: () => void }) {
  return (
    <>
      <span aria-hidden="true">·</span>
      <Tooltip content={p.hint}>
        <button
          type="button"
          onClick={p.onClick}
          aria-label={`${p.label}，${p.hint}`}
          className={`kanon-hit-area group -mx-1 inline-flex min-h-6 cursor-pointer pointer-coarse:min-h-10 items-center gap-0.5 rounded-badge px-1 underline decoration-dotted decoration-from-font underline-offset-4 transition-[color,background-color] duration-150 ease-[var(--ease-kanon)] hover:bg-muted/70 ${p.tone}`}
        >
          {p.label}
          <IconChevronRight
            size={11}
            stroke={1.5}
            aria-hidden="true"
            className="opacity-0 transition-opacity duration-150 group-hover:opacity-70 group-focus-visible:opacity-70"
          />
        </button>
      </Tooltip>
    </>
  );
}

function formatQuoteStamp(q: QuoteFreshness): { text: string; tone: string } | null {
  if (!q.settled) return { text: "行情更新中", tone: "text-ink-muted" };
  if (q.unavailable || !q.fetchedAt)
    return { text: "行情不可用 · 显示上次保存价", tone: "text-status-warn" };
  const at = new Date(q.fetchedAt);
  if (Number.isNaN(at.getTime())) return null;
  const hh = String(at.getHours()).padStart(2, "0");
  const mm = String(at.getMinutes()).padStart(2, "0");
  return { text: `行情 ${hh}:${mm}`, tone: "text-ink-muted" };
}

function QuoteStamp({ quotes }: { quotes: QuoteFreshness }) {
  const stamp = formatQuoteStamp(quotes);
  if (!stamp) return null;
  return (
    <>
      <span aria-hidden="true">·</span>
      <span className={stamp.tone} aria-live="polite">
        {stamp.text}
      </span>
    </>
  );
}

export function SingleLineTelemetry(p: {
  analytics: PortfolioAnalytics;
  quotes: QuoteFreshness;
  onFocusBuyZone: () => void;
  onFocusWarnings: () => void;
  onOpenStressTest: () => void;
}) {
  const { analytics } = p;
  const overCapCount = analytics.overCapTickers.length;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-ink-muted tabular-nums">
      <span>{analytics.activeCount} 跟踪</span>
      <TelemetryLink
        label={`仓位 ${formatPct(analytics.totalWeightPct, 0)}`}
        hint="打开组合压力测试"
        tone="transition-colors hover:text-ink-primary"
        onClick={p.onOpenStressTest}
      />
      {overCapCount > 0 ? (
        <TelemetryLink
          label={`${overCapCount} 超限`}
          hint="打开组合压力测试"
          tone="text-status-warn"
          onClick={p.onOpenStressTest}
        />
      ) : null}
      {analytics.inBuyZoneCount > 0 ? (
        <TelemetryLink
          label={`${analytics.inBuyZoneCount} 买点`}
          hint="只看买点内标的"
          tone="text-status-pass"
          onClick={p.onFocusBuyZone}
        />
      ) : null}
      {analytics.warningThesisCount > 0 ? (
        <TelemetryLink
          label={`${analytics.warningThesisCount} 预警`}
          hint="只看假设预警"
          tone="text-status-fail"
          onClick={p.onFocusWarnings}
        />
      ) : null}
      <QuoteStamp quotes={p.quotes} />
    </div>
  );
}
