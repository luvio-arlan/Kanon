"use client";

import type {
  EarningsComparisonItem,
  EarningsDeltaRecord,
  EarningsRevisionEntry,
} from "@kanon/core";
import { Badge, Button, cn, formatMoney } from "@kanon/ui";
import { IconArrowRight, IconFilePlus, IconLock, IconLockOpen } from "@tabler/icons-react";
import {
  formatIsoDate,
  formatOptionalNumber,
  formatSignedPct,
  GUIDANCE_VERDICT_BADGE,
  GUIDANCE_VERDICT_LABEL,
  nextAvailableStage,
  STAGE_LABEL,
  STAGE_ORDER,
} from "./earnings-delta-meta";

function formatProbPct(prob: number): string {
  const normalized = prob <= 1 ? prob * 100 : prob;
  return `${Math.round(normalized)}%`;
}

function TargetDeltaValue({
  priorBaseTarget,
  nextBaseTarget,
  targetDeltaPct,
  currency,
}: {
  priorBaseTarget: number;
  nextBaseTarget: number | null;
  targetDeltaPct: number | null;
  currency: string;
}) {
  if (nextBaseTarget === null) {
    return <div className="text-sm text-ink-muted">未调整</div>;
  }
  const badgeVariant =
    targetDeltaPct !== null && targetDeltaPct > 0
      ? "pass"
      : targetDeltaPct !== null && targetDeltaPct < 0
        ? "fail"
        : "default";
  return (
    <div className="flex flex-wrap items-center gap-1.5 font-figure text-sm tabular-nums">
      <span className="text-ink-secondary">{formatMoney(priorBaseTarget, currency)}</span>
      <IconArrowRight size={13} stroke={1.5} className="text-ink-muted" />
      <span className="font-semibold text-ink-primary">
        {formatMoney(nextBaseTarget, currency)}
      </span>
      {targetDeltaPct !== null ? (
        <Badge variant={badgeVariant}>{formatSignedPct(targetDeltaPct)}</Badge>
      ) : null}
    </div>
  );
}

function PreSnapshotBar({ delta, currency }: { delta: EarningsDeltaRecord; currency: string }) {
  const { preSnapshot, postDelta } = delta;
  const probs = preSnapshot.scenarioProbs;
  const LockIcon = preSnapshot.preForecastFrozen ? IconLock : IconLockOpen;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={preSnapshot.preForecastFrozen ? "pass" : "warn"}>
            <LockIcon size={12} stroke={1.5} />
            <span>{preSnapshot.preForecastFrozen ? "已冻结事前预测" : "未冻结事前预测"}</span>
          </Badge>
          {preSnapshot.frozenForecastIds.length > 0 ? (
            <span className="font-figure text-xs text-ink-muted tabular-nums">
              {preSnapshot.frozenForecastIds.length} 条事前预测
            </span>
          ) : null}
        </div>
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          快照 {formatIsoDate(preSnapshot.capturedAt)}
        </span>
      </div>
      <div className="grid grid-cols-1 divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-canvas/45 @md:grid-cols-3 @md:divide-x @md:divide-y-0">
        <div className="space-y-1 px-4 py-3">
          <div className="text-xs text-ink-muted">事前中性目标价</div>
          <div className="font-figure text-sm font-semibold text-ink-primary tabular-nums">
            {formatMoney(preSnapshot.priorBaseTarget, currency)}
          </div>
        </div>
        <div className="space-y-1 px-4 py-3">
          <div className="text-xs text-ink-muted">事前三情景权重</div>
          <div className="font-figure text-sm text-ink-primary tabular-nums">
            {formatProbPct(probs.bear)} / {formatProbPct(probs.base)} / {formatProbPct(probs.bull)}
          </div>
        </div>
        <div className="space-y-1 px-4 py-3">
          <div className="text-xs text-ink-muted">目标价变动</div>
          <TargetDeltaValue
            priorBaseTarget={preSnapshot.priorBaseTarget}
            nextBaseTarget={postDelta.nextBaseTarget}
            targetDeltaPct={postDelta.targetDeltaPct}
            currency={currency}
          />
        </div>
      </div>
    </div>
  );
}

function ComparisonsTable({ items }: { items: readonly EarningsComparisonItem[] }) {
  if (items.length === 0) {
    return <div className="pt-3 text-xs text-ink-muted">本季暂未录入实际与预期对比项。</div>;
  }
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-t border-hairline pt-3">
      <table className="w-full min-w-[520px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-hairline text-ink-muted">
            <th className="pb-2 pr-3 font-medium">指标</th>
            <th className="pb-2 pr-3 text-right font-medium">实际</th>
            <th className="pb-2 pr-3 text-right font-medium">团队预测</th>
            <th className="pb-2 pr-3 font-medium">管理层指引</th>
            <th className="pb-2 font-medium">指引对照</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {items.map((item) => (
            <tr
              key={`${item.metric}|${item.unit}|${item.actual ?? ""}|${item.teamForecast ?? ""}`}
              className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
            >
              <td className="py-2.5 pr-3 font-medium text-ink-primary">{item.metric}</td>
              <td className="py-2.5 pr-3 text-right font-figure text-ink-primary tabular-nums">
                {formatOptionalNumber(item.actual, item.unit)}
              </td>
              <td className="py-2.5 pr-3 text-right font-figure text-ink-secondary tabular-nums">
                {formatOptionalNumber(item.teamForecast, item.unit)}
              </td>
              <td className="py-2.5 pr-3 text-ink-secondary">{item.managementGuidance || "—"}</td>
              <td className="py-2.5">
                <Badge variant={GUIDANCE_VERDICT_BADGE[item.guidanceVerdict]}>
                  {GUIDANCE_VERDICT_LABEL[item.guidanceVerdict]}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StageTrailChips({
  revisions,
  latestStage,
}: {
  revisions: readonly EarningsRevisionEntry[];
  latestStage: EarningsDeltaRecord["latestStage"];
}) {
  const presentStages = new Set(revisions.map((r) => r.stage));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STAGE_ORDER.map((stage, idx) => {
        const active = presentStages.has(stage);
        const isLatest = stage === latestStage;
        return (
          <div key={stage} className="inline-flex items-center gap-1.5">
            {idx > 0 ? <IconArrowRight size={13} stroke={1.5} className="text-ink-muted" /> : null}
            <Badge
              variant={isLatest ? "coral" : active ? "titanium" : "default"}
              className={cn(!active && "opacity-45")}
            >
              {STAGE_LABEL[stage]}
            </Badge>
          </div>
        );
      })}
    </div>
  );
}

function RevisionRow({ entry }: { entry: EarningsRevisionEntry }) {
  return (
    <div className="space-y-1.5 py-3 first:pt-2 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="titanium">{STAGE_LABEL[entry.stage]}</Badge>
          <span className="text-sm font-medium text-ink-primary">{entry.sourceLabel}</span>
          {entry.accession ? (
            <span className="font-figure text-xs text-ink-muted tabular-nums">
              {entry.accession}
            </span>
          ) : null}
        </div>
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          {formatIsoDate(entry.recordedAt)}
        </span>
      </div>
      {entry.summary ? (
        <p className="text-xs leading-relaxed text-ink-secondary">{entry.summary}</p>
      ) : null}
    </div>
  );
}

export interface EarningsDeltaSummaryProps {
  delta: EarningsDeltaRecord;
  currency: string;
  onAppendRevision: () => void;
}

export function EarningsDeltaSummary({
  delta,
  currency,
  onAppendRevision,
}: EarningsDeltaSummaryProps) {
  const canAppend = delta.status === "open" || nextAvailableStage(delta.latestStage) !== null;
  return (
    <div className="divide-y divide-hairline">
      <section className="space-y-3 py-5 first:pt-0">
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted">变化</h3>
        <PreSnapshotBar delta={delta} currency={currency} />
        <ComparisonsTable items={delta.comparisons} />
      </section>
      <section className="space-y-3 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-xs font-semibold tracking-wide text-ink-muted">依据</h3>
            <StageTrailChips revisions={delta.revisions} latestStage={delta.latestStage} />
          </div>
          {canAppend ? (
            <Button variant="ghost" size="xs" onClick={onAppendRevision}>
              <IconFilePlus size={14} stroke={1.5} />
              <span>追加修订</span>
            </Button>
          ) : null}
        </div>
        <div className="divide-y divide-hairline border-t border-hairline">
          {delta.revisions.map((entry) => (
            <RevisionRow key={`${entry.idempotencyKey}|${entry.recordedAt}`} entry={entry} />
          ))}
        </div>
      </section>
    </div>
  );
}
