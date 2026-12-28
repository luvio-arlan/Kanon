"use client";

import {
  formatOdds,
  type RevisionSnapshot,
  type RevisionStep,
  type ThesisRevision,
} from "@kanon/core";
import { ActionMenu, Badge } from "@kanon/ui";
import { IconArrowRight, IconChevronDown } from "@tabler/icons-react";
import { useState } from "react";
import { formatDeltaPct, formatRevisionMoney } from "../../lib/revision-format";

export const STEP_LABELS: Record<RevisionStep, string> = {
  create: "建档立项",
  business_filter: "商业质量",
  hypotheses: "核心假设",
  catalysts: "催化剂日程",
  cross_checks: "交叉验证",
  valuation: "三情景估值",
  price_anchor: "现价校准",
  discipline: "交易纪律",
  portfolio: "组合仓位",
  quarterly_review: "季度复盘",
};

const HYP_STATUS_LABEL = {
  validated: "已验证",
  watching: "跟踪中",
  warning: "预警",
  invalidated: "已证伪",
} as const;

function DiffMetricCell(p: { label: string; before: string; after: string; delta?: string }) {
  const deltaTone = p.delta?.startsWith("+")
    ? "text-status-pass"
    : p.delta?.startsWith("-")
      ? "text-status-fail"
      : "text-ink-secondary";
  return (
    <div className="px-3.5 py-2.5">
      <div className="text-xs text-ink-muted">{p.label}</div>
      <div className="mt-1 flex items-center gap-1.5 font-figure text-xs tabular-nums">
        <span className="text-ink-muted">{p.before}</span>
        <IconArrowRight size={12} stroke={1.5} className="text-ink-muted" />
        <span className="font-semibold text-ink-primary">{p.after}</span>
        {p.delta ? <span className={`ml-auto ${deltaTone}`}>{p.delta}</span> : null}
      </div>
    </div>
  );
}

function HypothesisDiffList({
  older,
  newer,
}: {
  older: RevisionSnapshot;
  newer: RevisionSnapshot;
}) {
  const changes = newer.hypotheses.map((curr, idx) => {
    const prev = older.hypotheses.find((h) => h.title === curr.title) ?? older.hypotheses[idx];
    const changed = !prev || prev.status !== curr.status;
    return {
      title: curr.title,
      prevStatus: prev?.status ?? null,
      nextStatus: curr.status,
      changed,
    };
  });

  return (
    <div className="space-y-1.5 pt-1">
      <div className="text-xs font-medium text-ink-secondary">核心假设状态演变</div>
      <div className="space-y-1">
        {changes.map((c) => (
          <div
            key={c.title}
            className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface px-3 py-1.5 text-xs"
          >
            <span className="text-ink-primary">{c.title}</span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span className="text-ink-muted">
                {c.prevStatus ? HYP_STATUS_LABEL[c.prevStatus] : "新增"}
              </span>
              <IconArrowRight size={12} stroke={1.5} className="text-ink-muted" />
              <Badge variant={c.changed ? "coral" : "default"}>
                {HYP_STATUS_LABEL[c.nextStatus]}
              </Badge>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DiffMetricGrid({
  older,
  latest,
  currency,
}: {
  older: RevisionSnapshot;
  latest: RevisionSnapshot;
  currency: string;
}) {
  const readinessDiff = latest.readinessScore - older.readinessScore;
  return (
    <div className="grid grid-cols-1 divide-y divide-hairline overflow-hidden rounded-control border border-hairline bg-surface @md:grid-cols-2 @3xl:grid-cols-4 @3xl:divide-x @3xl:divide-y-0">
      <DiffMetricCell
        label="参考现价"
        before={formatRevisionMoney(older.currentPrice, currency)}
        after={formatRevisionMoney(latest.currentPrice, currency)}
        delta={formatDeltaPct(older.currentPrice, latest.currentPrice)}
      />
      <DiffMetricCell
        label="中性目标价"
        before={formatRevisionMoney(older.baseTarget, currency)}
        after={formatRevisionMoney(latest.baseTarget, currency)}
        delta={formatDeltaPct(older.baseTarget, latest.baseTarget)}
      />
      <DiffMetricCell
        label="风险回报赔率"
        before={formatOdds(older.riskRewardRatio)}
        after={formatOdds(latest.riskRewardRatio)}
      />
      <DiffMetricCell
        label="研究成熟度"
        before={`${older.readinessScore}%`}
        after={`${latest.readinessScore}%`}
        delta={`${readinessDiff >= 0 ? "+" : ""}${readinessDiff}pt`}
      />
    </div>
  );
}

export function CognitiveDiffPanel({
  snapshots,
  currency,
}: {
  snapshots: readonly (ThesisRevision & { snapshot: RevisionSnapshot })[];
  currency: string;
}) {
  const latest = snapshots[0];
  const baselineOptions = snapshots.slice(1);
  const [baseId, setBaseId] = useState(baselineOptions[0]?.id ?? "");
  const older = baselineOptions.find((r) => r.id === baseId) ?? baselineOptions[0];
  if (!latest || !older) return null;

  const menuItems = baselineOptions.map((r) => ({
    id: r.id,
    label: `${r.createdAt.slice(5, 16).replace("T", " ")} · ${STEP_LABELS[r.step]}`,
    selected: r.id === older.id,
    onSelect: () => setBaseId(r.id),
  }));
  const olderLabel = `${older.createdAt.slice(5, 16).replace("T", " ")} · ${STEP_LABELS[older.step]}`;
  return (
    <div className="mb-4 space-y-3 rounded-panel border border-hairline bg-muted/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-primary">认知演进快照对比</span>
        <div className="flex items-center gap-2">
          <span className="text-ink-muted">基准版本：</span>
          <ActionMenu
            ariaLabel="选择对比基准版本"
            placement="bottom end"
            items={menuItems}
            trigger={
              <>
                <span className="font-figure tabular-nums">{olderLabel}</span>
                <IconChevronDown
                  size={13}
                  stroke={1.5}
                  className="kanon-chevron transition-transform duration-150 ease-[var(--ease-kanon)]"
                />
              </>
            }
          />
          <span className="text-ink-muted">vs 最新</span>
        </div>
      </div>
      <DiffMetricGrid older={older.snapshot} latest={latest.snapshot} currency={currency} />
      <HypothesisDiffList older={older.snapshot} newer={latest.snapshot} />
    </div>
  );
}
