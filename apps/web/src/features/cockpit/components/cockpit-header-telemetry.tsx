"use client";

import type { PortfolioAnalytics, ThesisDetail } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import {
  IconAlertTriangle,
  IconChartPie,
  IconChecklist,
  IconRefresh,
  IconTargetArrow,
} from "@tabler/icons-react";
import { describeQuoteFreshness, type QuoteFreshnessInput } from "@/shared/lib/fetch-market-quotes";

import type { LiveMarketQuotesState } from "../lib/use-live-market-quotes";

export type QuoteFreshness = QuoteFreshnessInput & {
  loading: boolean;
  refresh: () => void;
  hasTickers: boolean;
};

export function headerQuotes(
  market: LiveMarketQuotesState,
  theses: readonly ThesisDetail[],
): QuoteFreshness {
  const active = theses.filter((t) => t.status === "active");
  return {
    hasTickers: active.length > 0,
    missingCount: active.filter((t) => !market.quotes[t.ticker]).length,
    loading: market.loading,
    settled: market.settled,
    fetchedAt: market.fetchedAt,
    error: market.error,
    unavailable: !active.some((t) => market.quotes[t.ticker]),
    refresh: () => void market.refresh(true),
  };
}

export function QuoteStamp({ quotes }: { quotes: QuoteFreshness }) {
  if (!quotes.hasTickers) return null;
  const stamp = describeQuoteFreshness(quotes);
  return (
    <p
      className={cn(
        "flex min-h-6 items-center gap-1 font-figure text-xs text-ink-muted tabular-nums",
        stamp?.tone,
      )}
    >
      <span aria-live="polite">
        {quotes.loading && quotes.settled ? "正在刷新行情…" : stamp?.text}
      </span>
      <Tooltip content="刷新行情，不改写档案参考价">
        <button
          type="button"
          aria-label="刷新行情"
          aria-disabled={quotes.loading}
          onClick={quotes.loading ? undefined : quotes.refresh}
          className="inline-flex cursor-pointer items-center justify-center rounded-control text-ink-muted hover:bg-muted hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-coral/60 aria-disabled:cursor-wait"
        >
          <IconRefresh
            size={14}
            stroke={1.5}
            className={quotes.loading ? "motion-safe:animate-spin" : undefined}
          />
        </button>
      </Tooltip>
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

type SignalTone = "neutral" | "pass" | "attention";

const ICON_TONE: Record<SignalTone, string> = {
  neutral: "text-ink-muted",
  pass: "text-status-pass",
  attention: "text-accent-coral",
};

interface Signal {
  label: string;
  value: string;
  note: string;
  hint: string;
  tone: SignalTone;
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
      tone: analytics.overCapTickers.length > 0 ? "attention" : "neutral",
      Icon: IconChartPie,
      onClick: p.onOpenStressTest,
    },
    {
      label: "买点内",
      value: `${analytics.inBuyZoneCount}`,
      note: `已设情景 ${analytics.valuedCount}/${analytics.activeCount}`,
      hint: "只看买点内标的",
      tone: analytics.inBuyZoneCount > 0 ? "pass" : "neutral",
      Icon: IconTargetArrow,
      onClick: p.onFocusBuyZone,
    },
    {
      label: "假设预警",
      value: `${analytics.warningThesisCount}`,
      note: analytics.warningThesisCount > 0 ? "有假设触及阈值" : "没有假设触及阈值",
      hint: "只看假设预警",
      tone: analytics.warningThesisCount > 0 ? "attention" : "neutral",
      Icon: IconAlertTriangle,
      onClick: p.onFocusWarnings,
    },
    {
      label: "待复核",
      value: `${p.reviewCount}`,
      note: p.reviewCount > 0 ? "冲突优先核对" : "没有待核对的判断",
      hint: "查看待复核清单",
      tone: "neutral",
      Icon: IconChecklist,
      onClick: p.onFocusReview,
    },
  ];
}

function SignalTile({ signal }: { signal: Signal }) {
  const { Icon } = signal;
  return (
    <Tooltip content={signal.hint} triggerClassName="block w-full">
      <button
        type="button"
        onClick={signal.onClick}
        aria-label={`${signal.label} ${signal.value}，${signal.hint}`}
        className="flex w-full cursor-pointer flex-col rounded-card bg-titanium-subtle px-5 py-4 text-left transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70"
      >
        <span className="flex items-center justify-between text-sm font-medium text-ink-secondary">
          {signal.label}
          <Icon size={17} stroke={1.5} className={ICON_TONE[signal.tone]} />
        </span>
        <span className="mt-3 font-figure text-display-sm font-medium leading-none tracking-[-0.045em] text-ink-primary tabular-nums">
          {signal.value}
        </span>
        <span className="mt-2 truncate text-xs text-ink-muted">{signal.note}</span>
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
      {buildSignals(p).map((signal) => (
        <SignalTile key={signal.label} signal={signal} />
      ))}
    </section>
  );
}
