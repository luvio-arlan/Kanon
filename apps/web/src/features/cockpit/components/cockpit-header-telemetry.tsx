"use client";

import type { PortfolioAnalytics } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import {
  IconAlertTriangle,
  IconChartPie,
  IconChecklist,
  IconTargetArrow,
} from "@tabler/icons-react";
import type { CSSProperties } from "react";
import { describeQuoteFreshness, type QuoteFreshnessInput } from "@/shared/lib/fetch-market-quotes";

export type QuoteFreshness = QuoteFreshnessInput;

export function QuoteStamp({ quotes }: { quotes: QuoteFreshness }) {
  const stamp = describeQuoteFreshness(quotes);
  return (
    <p
      className={cn("min-h-5 font-figure text-sm text-ink-muted tabular-nums", stamp?.tone)}
      aria-live="polite"
    >
      {stamp?.text}
    </p>
  );
}

interface TelemetryProps {
  analytics: PortfolioAnalytics;
  onFocusBuyZone: () => void;
  onFocusWarnings: () => void;
  reviewCount: number;
  onFocusReview: () => void;
  onOpenStressTest: () => void;
}

interface Signal {
  label: string;
  value: string;
  note: string;
  hint: string;
  voice: number;
  quiet: boolean;
  Icon: typeof IconChartPie;
  onClick: () => void;
}

function describeWeightNote(analytics: PortfolioAnalytics): string {
  const over = analytics.overCapTickers.length;
  return over > 0 ? `${over} 家超过上限` : `${analytics.activeCount} 家在跟踪`;
}

function buildSignals(p: TelemetryProps): Signal[] {
  const { analytics } = p;
  return [
    {
      label: "组合仓位",
      value: formatPct(analytics.totalWeightPct, 0),
      note: describeWeightNote(analytics),
      hint: "打开组合压力测试",
      voice: 3,
      quiet: false,
      Icon: IconChartPie,
      onClick: p.onOpenStressTest,
    },
    {
      label: "买点内",
      value: `${analytics.inBuyZoneCount}`,
      note: `估值有效 ${analytics.valuedCount}/${analytics.activeCount}`,
      hint: "只看买点内标的",
      voice: 4,
      quiet: analytics.inBuyZoneCount === 0,
      Icon: IconTargetArrow,
      onClick: p.onFocusBuyZone,
    },
    {
      label: "假设预警",
      value: `${analytics.warningThesisCount}`,
      note: analytics.warningThesisCount > 0 ? "有假设触及阈值" : "没有假设触及阈值",
      hint: "只看假设预警",
      voice: 1,
      quiet: analytics.warningThesisCount === 0,
      Icon: IconAlertTriangle,
      onClick: p.onFocusWarnings,
    },
    {
      label: "待复核",
      value: `${p.reviewCount}`,
      note: p.reviewCount > 0 ? "先看冲突，再看缺依据" : "没有待核对的判断",
      hint: "查看待复核清单",
      voice: 5,
      quiet: p.reviewCount === 0,
      Icon: IconChecklist,
      onClick: p.onFocusReview,
    },
  ];
}

function SignalTile({ signal, order }: { signal: Signal; order: number }) {
  const { Icon } = signal;
  return (
    <Tooltip content={signal.hint} triggerClassName="block w-full">
      <button
        type="button"
        data-voice={signal.voice}
        style={{ "--voice": order } as CSSProperties}
        onClick={signal.onClick}
        aria-label={`${signal.label} ${signal.value}，${signal.hint}`}
        className={cn(
          "kanon-voice kanon-lift flex w-full cursor-pointer flex-col rounded-card px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-voice",
          signal.quiet ? "bg-muted" : "bg-voice-soft",
        )}
      >
        <span
          className={cn(
            "flex items-center justify-between text-sm font-medium",
            signal.quiet ? "text-ink-secondary" : "text-voice",
          )}
        >
          {signal.label}
          <Icon size={18} stroke={1.6} />
        </span>
        <span className="mt-3 font-figure text-display-sm font-medium leading-none tracking-[-0.045em] text-ink-primary tabular-nums">
          {signal.value}
        </span>
        <span className="mt-2 truncate text-xs text-ink-secondary">{signal.note}</span>
      </button>
    </Tooltip>
  );
}

export function PortfolioSignals(p: TelemetryProps) {
  return (
    <section
      aria-label="组合信号"
      className="grid grid-cols-2 gap-3 pb-6 pt-5 @3xl:grid-cols-4 @3xl:gap-4"
    >
      {buildSignals(p).map((signal, index) => (
        <SignalTile key={signal.label} signal={signal} order={index} />
      ))}
    </section>
  );
}
