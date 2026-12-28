"use client";

import type { PortfolioAnalytics } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Tooltip } from "@kanon/ui";
import { describeQuoteFreshness, type QuoteFreshnessInput } from "@/shared/lib/fetch-market-quotes";

export type QuoteFreshness = QuoteFreshnessInput;

function TelemetryLink(p: { label: string; hint: string; tone: string; onClick: () => void }) {
  return (
    <>
      <span aria-hidden="true">·</span>
      <Tooltip content={p.hint}>
        <button
          type="button"
          onClick={p.onClick}
          aria-label={`${p.label}，${p.hint}`}
          className={`kanon-hit-area -mx-1 inline-flex min-h-6 cursor-pointer pointer-coarse:min-h-10 items-center rounded-badge px-1 underline decoration-dotted decoration-from-font underline-offset-4 transition-[color,background-color] duration-150 ease-[var(--ease-kanon)] hover:bg-muted/70 ${p.tone}`}
        >
          {p.label}
        </button>
      </Tooltip>
    </>
  );
}

function QuoteStamp({ quotes }: { quotes: QuoteFreshness }) {
  const stamp = describeQuoteFreshness(quotes);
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

interface TelemetryProps {
  analytics: PortfolioAnalytics;
  quotes: QuoteFreshness;
  onFocusBuyZone: () => void;
  onFocusWarnings: () => void;
  reviewCount: number;
  onFocusReview: () => void;
  onOpenStressTest: () => void;
}

function buildSignals(p: TelemetryProps) {
  const { analytics } = p;
  return [
    {
      count: analytics.overCapTickers.length,
      label: "超限",
      hint: "打开组合压力测试",
      tone: "text-status-warn",
      onClick: p.onOpenStressTest,
    },
    {
      count: analytics.inBuyZoneCount,
      label: "买点",
      hint: `只看买点内标的（在 ${analytics.valuedCount}/${analytics.activeCount} 个估值有效的档案中统计）`,
      tone: "text-status-pass",
      onClick: p.onFocusBuyZone,
    },
    {
      count: analytics.warningThesisCount,
      label: "预警",
      hint: "只看假设预警",
      tone: "text-status-fail",
      onClick: p.onFocusWarnings,
    },
    {
      count: p.reviewCount,
      label: "待复核",
      hint: "查看待复核清单",
      tone: "text-ink-primary",
      onClick: p.onFocusReview,
    },
  ].filter((signal) => signal.count > 0);
}

export function SingleLineTelemetry(p: TelemetryProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-figure text-xs text-ink-muted tabular-nums">
      <span>{p.analytics.activeCount} 跟踪</span>
      <TelemetryLink
        label={`仓位 ${formatPct(p.analytics.totalWeightPct, 0)}`}
        hint="打开组合压力测试"
        tone="transition-colors hover:text-ink-primary"
        onClick={p.onOpenStressTest}
      />
      {buildSignals(p).map((signal) => (
        <TelemetryLink
          key={signal.label}
          label={`${signal.count} ${signal.label}`}
          hint={signal.hint}
          tone={signal.tone}
          onClick={signal.onClick}
        />
      ))}
      <QuoteStamp quotes={p.quotes} />
    </div>
  );
}
