"use client";

import {
  describeStaleModel,
  describeValuationGap,
  detectScenarioBreach,
  formatPct,
  MISSING_MARGIN_REASON,
  MISSING_ODDS_LABEL,
  type MissingOddsKind,
  scenarioBreachMessage,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, type BadgeProps, cn, RollingNumber, Tooltip } from "@kanon/ui";
import { IconAlertTriangle, IconArrowRight } from "@tabler/icons-react";
import Link from "next/link";
import type { ComponentProps } from "react";

const GAP_TITLE = {
  margin: "（中性目标 − 价格）÷ 中性目标",
  premium: "价格高于中性目标：（价格 − 中性目标）÷ 中性目标",
} as const;

export function MissingMetric({ reason, className }: { reason: string; className?: string }) {
  return (
    <Tooltip content={reason}>
      <span className={cn("font-figure tabular-nums text-ink-muted", className)}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">缺失：{reason}</span>
      </span>
    </Tooltip>
  );
}

export function NullableRollingNumber({
  value,
  reason,
  ...rest
}: Omit<ComponentProps<typeof RollingNumber>, "value"> & {
  value: number | null;
  reason: string;
}) {
  if (value === null || !Number.isFinite(value)) return <MissingMetric reason={reason} />;
  return <RollingNumber value={value} {...rest} />;
}

export function OddsTag(p: {
  text: string;
  missing: MissingOddsKind | null;
  variant: BadgeProps["variant"];
}) {
  if (p.missing === null) {
    return (
      <Badge variant={p.variant} className="font-figure tabular-nums">
        {p.text}
      </Badge>
    );
  }
  const tone = p.missing === "untouched" ? "text-ink-muted" : "text-status-warn";
  return (
    <span className="inline-flex flex-col items-end">
      <span className="font-figure text-sm text-ink-muted">—</span>
      <span className={cn("font-sans text-xs", tone)}>{MISSING_ODDS_LABEL[p.missing]}</span>
    </span>
  );
}

export function ScenarioOrderWarning() {
  return (
    <p role="status" className="mt-5 text-xs text-status-warn">
      情景排序无效：乐观目标价不高于悲观目标价，无法标出价格在区间中的位置。请先核对三情景。
    </p>
  );
}

export function ValuationGapText({
  marginPct,
  decimals = 1,
  label = "always",
  passAtPct,
  className,
}: {
  marginPct: number | null;
  decimals?: number;
  label?: "always" | "premium" | "never";
  passAtPct?: number;
  className?: string;
}) {
  const gap = describeValuationGap(marginPct);
  if (!gap || marginPct === null) {
    return <MissingMetric reason={MISSING_MARGIN_REASON} className={className} />;
  }
  const tone =
    gap.kind === "premium"
      ? "text-status-warn"
      : passAtPct !== undefined && marginPct >= passAtPct
        ? "text-status-pass"
        : undefined;
  return (
    <Tooltip content={GAP_TITLE[gap.kind]}>
      <span className={cn("font-figure tabular-nums", tone, className)}>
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
  "flex gap-2 rounded-control border border-status-warn/20 bg-status-warn-soft text-xs text-status-warn";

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
