"use client";

import { type Hypothesis, isHypothesisDue, todayIsoUtc } from "@kanon/core";
import { cn, Input } from "@kanon/ui";
import type { ReactNode } from "react";

function MetricCell(p: { label: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div
      className={`px-6 py-3.5 transition-colors duration-200 ease-[var(--ease-kanon)] focus-within:bg-surface/85 @md:px-7 ${p.className ?? ""}`}
    >
      <div className="mb-1 flex items-center gap-2 text-xs text-ink-muted">{p.label}</div>
      {p.children}
    </div>
  );
}

function CheckByLabel({ item }: { item: Hypothesis }) {
  if (isHypothesisDue(item, todayIsoUtc()))
    return (
      <>
        检验日<span className="font-medium text-status-warn">已到，待结论</span>
      </>
    );
  return "检验日";
}

export function HypothesisMetricStrip({
  item,
  onChange,
}: {
  item: Hypothesis;
  onChange: (next: Hypothesis) => void;
}) {
  return (
    <div className="grid grid-cols-1 divide-y divide-hairline border-b border-hairline bg-canvas/35 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_196px] @3xl:divide-x @3xl:divide-y-0">
      <MetricCell label="观测指标">
        <Input
          variant="editorial"
          value={item.metricLabel}
          onChange={(e) => onChange({ ...item, metricLabel: e.target.value })}
          aria-label="观测指标"
          placeholder="例如：数据中心营收增速"
        />
      </MetricCell>
      <MetricCell label="证伪阈值">
        <Input
          variant="editorial"
          value={item.threshold}
          onChange={(e) => onChange({ ...item, threshold: e.target.value })}
          aria-label="证伪阈值"
          placeholder="例如：连续两季低于 20%"
          className="font-figure tabular-nums"
        />
      </MetricCell>
      <MetricCell label={<CheckByLabel item={item} />}>
        <Input
          type="date"
          variant="editorial"
          value={item.checkBy ?? ""}
          onChange={(e) => onChange({ ...item, checkBy: e.target.value || null })}
          aria-label="检验日"
          className={cn(
            "font-figure tabular-nums [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-45 [&::-webkit-calendar-picker-indicator]:hover:opacity-80 [&::-webkit-datetime-edit-fields-wrapper]:p-0 [&::-webkit-datetime-edit]:p-0",
            !item.checkBy && "text-ink-muted/65",
          )}
        />
      </MetricCell>
    </div>
  );
}
