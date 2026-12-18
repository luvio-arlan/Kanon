"use client";

import {
  describeStaleModel,
  describeValuationGap,
  detectScenarioBreach,
  formatPct,
  scenarioBreachMessage,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { IconAlertTriangle, IconArrowRight } from "@tabler/icons-react";
import Link from "next/link";

const GAP_TITLE = {
  margin: "（中性目标 − 价格）÷ 中性目标",
  premium: "价格高于中性目标：（价格 − 中性目标）÷ 中性目标",
} as const;

export function ValuationGapText({
  marginPct,
  decimals = 1,
  label = "always",
  passAtPct,
  className,
}: {
  marginPct: number;
  decimals?: number;
  label?: "always" | "premium" | "never";
  passAtPct?: number;
  className?: string;
}) {
  const gap = describeValuationGap(marginPct);
  const tone =
    gap.kind === "premium"
      ? "text-status-warn"
      : passAtPct !== undefined && marginPct >= passAtPct
        ? "text-status-pass"
        : undefined;
  return (
    <Tooltip content={GAP_TITLE[gap.kind]}>
      <span className={cn("font-mono tabular-nums", tone, className)}>
        {label === "always" || (label === "premium" && gap.kind === "premium")
          ? `${gap.label} `
          : ""}
        {formatPct(gap.magnitudePct, decimals)}
      </span>
    </Tooltip>
  );
}

const STALE_MODEL_HINT =
  "价格已远离建模时的参考价，赔率暂停计算。先按最新财报更新 EPS 与估值倍数。";

const NOTICE_SHELL =
  "flex gap-2 rounded-control border border-status-warn/40 bg-status-warn-soft text-xs text-status-warn";

export function ScenarioBreachNotice({
  summary,
  priceLabel,
  reviewHref,
  compact = false,
}: {
  summary: Pick<ValuationScenarioSummary, "currentPrice" | "modelPrice" | "bear" | "bull">;
  priceLabel?: string;
  reviewHref?: string;
  compact?: boolean;
}) {
  const stale = describeStaleModel(summary);
  const message = stale
    ? { title: stale, hint: STALE_MODEL_HINT }
    : scenarioBreachMessage(detectScenarioBreach(summary), priceLabel);
  if (!message) return null;
  if (compact) return <CompactBreachNotice message={message} reviewHref={reviewHref} />;
  return (
    <div role="status" className={cn(NOTICE_SHELL, "items-start px-4 py-3")}>
      <IconAlertTriangle size={15} stroke={1.5} className="mt-px shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <div className="font-semibold">{message.title}</div>
        <p className="mt-0.5 leading-relaxed text-ink-secondary">{message.hint}</p>
      </div>
    </div>
  );
}

function CompactBreachNotice({
  message,
  reviewHref,
}: {
  message: { title: string; hint: string };
  reviewHref?: string;
}) {
  const body = (
    <>
      <IconAlertTriangle size={13} stroke={1.5} className="shrink-0" aria-hidden="true" />
      <span className="truncate font-medium">{message.title}</span>
      {reviewHref ? (
        <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-ink-secondary transition-transform duration-150 ease-[var(--ease-kanon)] group-hover/breach:translate-x-0.5">
          重审估值
          <IconArrowRight size={12} stroke={1.5} aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
  const compactCls = cn(NOTICE_SHELL, "group/breach items-center px-3 py-2");
  return reviewHref ? (
    <Tooltip content={message.hint} triggerClassName="flex">
      <Link href={reviewHref} className={cn(compactCls, "hover:border-status-warn/60")}>
        {body}
      </Link>
    </Tooltip>
  ) : (
    <Tooltip content={message.hint} triggerClassName="flex">
      <div role="status" className={compactCls}>
        {body}
      </div>
    </Tooltip>
  );
}
