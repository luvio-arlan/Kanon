"use client";

import type {
  EarningsDeltaOpenOrUpdateInput,
  EarningsDeltaRecord,
  EarningsDeltaSignInput,
  ThesisDetail,
} from "@kanon/core";
import { Badge, Button, Card, cn, Spinner } from "@kanon/ui";
import { IconFileDiff, IconPlus, IconX } from "@tabler/icons-react";
import {
  FISCAL_PERIODS,
  formatQuarterCode,
  STAGE_LABEL,
  VERDICT_META,
} from "./earnings-delta-meta";
import { EarningsDeltaOpenForm } from "./earnings-delta-open-form";
import { EarningsDeltaSignSection } from "./earnings-delta-sign-section";
import { EarningsDeltaSummary } from "./earnings-delta-summary";
import { type PanelMode, useEarningsDeltaPanelState } from "./use-earnings-delta-state";

export interface EarningsDeltaPanelProps {
  thesis: ThesisDetail;
  livePrice?: number | null;
  onClose?: () => void;
}

function PanelHeader(p: {
  ticker: string;
  livePrice?: number | null;
  mode: PanelMode;
  hasDeltas: boolean;
  onNewQuarter: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <IconFileDiff size={16} stroke={1.5} className="text-ink-muted" />
        <h2 className="text-sm font-semibold text-ink-primary">财报更新变更单</h2>
        <Badge variant="mono">{p.ticker}</Badge>
        {p.livePrice != null && Number.isFinite(p.livePrice) ? (
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            现价 ${p.livePrice.toFixed(2)}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {p.hasDeltas && p.mode !== "create" ? (
          <Button variant="outline" size="xs" onClick={p.onNewQuarter}>
            <IconPlus size={14} stroke={1.5} />
            <span>新建季度</span>
          </Button>
        ) : null}
        {p.onClose ? (
          <Button variant="ghost" size="icon-sm" onClick={p.onClose} aria-label="关闭财报变更单">
            <IconX size={15} stroke={1.5} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function QuarterPillBar(p: {
  deltas: readonly EarningsDeltaRecord[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  if (p.deltas.length <= 1) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-hairline pb-3">
      {p.deltas.map((d) => {
        const selected = d.id === p.activeId;
        const verdictLabel = d.verdict ? VERDICT_META[d.verdict].label : STAGE_LABEL[d.latestStage];
        return (
          <button
            key={d.id}
            type="button"
            aria-pressed={selected}
            onClick={() => p.onSelect(d.id)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-pill border px-3 py-1 text-xs transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-kanon)]",
              selected
                ? "border-strong bg-titanium font-medium text-ink-primary shadow-button"
                : "border-hairline bg-surface text-ink-secondary hover:border-strong hover:text-ink-primary",
            )}
          >
            <span className="font-mono tabular-nums">
              {formatQuarterCode(d.fiscalYear, d.fiscalPeriod)}
            </span>
            <span className="text-ink-muted">· {verdictLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

function ActiveDeltaView(p: {
  active: EarningsDeltaRecord;
  busy: boolean;
  onStartAppend: () => void;
  onSign: (input: EarningsDeltaSignInput) => Promise<boolean>;
}) {
  return (
    <div className="space-y-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-ink-primary tabular-nums">
            {formatQuarterCode(p.active.fiscalYear, p.active.fiscalPeriod)}
          </span>
          <Badge variant={p.active.status === "signed" ? "pass" : "warn"}>
            {p.active.status === "signed" ? "已签字锁定" : "待签字"}
          </Badge>
        </div>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {p.active.revisions.length} 次修订
        </span>
      </div>
      <EarningsDeltaSummary delta={p.active} onAppendRevision={p.onStartAppend} />
      <EarningsDeltaSignSection
        key={`${p.active.id}-${p.active.updatedAt}`}
        delta={p.active}
        busy={p.busy}
        onSign={p.onSign}
      />
    </div>
  );
}

function PanelStatusBlock(p: { loading: boolean; loadError: string | null; onReload: () => void }) {
  if (p.loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-xs text-ink-muted">
        <Spinner size="xs" decorative />
        <span>加载财报变更单…</span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-status-fail">
      <span>{p.loadError}</span>
      <Button variant="outline" size="xs" onClick={p.onReload}>
        重试
      </Button>
    </div>
  );
}

function PanelBody(p: {
  loading: boolean;
  loadError: string | null;
  mode: PanelMode;
  active: EarningsDeltaRecord | null;
  latest: EarningsDeltaRecord | null;
  hasDeltas: boolean;
  busy: boolean;
  onReload: () => void;
  onCancelForm: () => void;
  onStartAppend: () => void;
  onOpenOrUpdate: (input: EarningsDeltaOpenOrUpdateInput) => Promise<boolean>;
  onSign: (input: EarningsDeltaSignInput) => Promise<boolean>;
}) {
  if (p.loading || p.loadError) {
    return <PanelStatusBlock loading={p.loading} loadError={p.loadError} onReload={p.onReload} />;
  }
  if (p.mode === "create" || !p.active) {
    return (
      <EarningsDeltaOpenForm
        key="create"
        previous={p.latest}
        busy={p.busy}
        onCancel={p.hasDeltas ? p.onCancelForm : undefined}
        onSubmit={p.onOpenOrUpdate}
      />
    );
  }
  if (p.mode === "append") {
    return (
      <EarningsDeltaOpenForm
        key={`append-${p.active.id}-${p.active.revisions.length}`}
        appendTarget={p.active}
        busy={p.busy}
        onCancel={p.onCancelForm}
        onSubmit={p.onOpenOrUpdate}
      />
    );
  }
  return (
    <ActiveDeltaView
      active={p.active}
      busy={p.busy}
      onStartAppend={p.onStartAppend}
      onSign={p.onSign}
    />
  );
}

function latestDelta(deltas: readonly EarningsDeltaRecord[]): EarningsDeltaRecord | null {
  const rank = (d: EarningsDeltaRecord) =>
    d.fiscalYear * 10 + FISCAL_PERIODS.indexOf(d.fiscalPeriod);
  return deltas.reduce<EarningsDeltaRecord | null>(
    (best, d) => (best === null || rank(d) > rank(best) ? d : best),
    null,
  );
}

export function EarningsDeltaPanel({ thesis, livePrice, onClose }: EarningsDeltaPanelProps) {
  const s = useEarningsDeltaPanelState(thesis.id);
  const active = s.deltas.find((d) => d.id === s.activeId) ?? s.deltas[0] ?? null;

  return (
    <Card className="space-y-4 p-5">
      <PanelHeader
        ticker={thesis.ticker}
        livePrice={livePrice ?? thesis.currentPrice}
        mode={s.mode}
        hasDeltas={s.deltas.length > 0}
        onNewQuarter={() => s.setMode("create")}
        onClose={onClose}
      />
      <QuarterPillBar
        deltas={s.deltas}
        activeId={active?.id ?? null}
        onSelect={(id) => {
          s.setActiveId(id);
          s.setMode("view");
        }}
      />
      <PanelBody
        loading={s.loading}
        loadError={s.loadError}
        mode={s.mode}
        active={active}
        latest={latestDelta(s.deltas)}
        hasDeltas={s.deltas.length > 0}
        busy={s.busy}
        onReload={() => void s.reload()}
        onCancelForm={() => s.setMode("view")}
        onStartAppend={() => s.setMode("append")}
        onOpenOrUpdate={s.handleOpenOrUpdate}
        onSign={s.handleSign}
      />
    </Card>
  );
}
