"use client";

import type {
  EarningsDeltaRecord,
  EarningsDeltaVerdict,
  EarningsHypothesisDelta,
} from "@kanon/core";
import { Badge, ButtonGroup, ButtonGroupItem, Input, Tooltip } from "@kanon/ui";
import { IconShieldCheck } from "@tabler/icons-react";
import {
  formatIsoDate,
  HYPOTHESIS_VERDICT_META,
  HYPOTHESIS_VERDICT_ORDER,
  VERDICT_META,
} from "./earnings-delta-meta";

export interface SignDraft {
  verdict: EarningsDeltaVerdict;
  rationale: string;
  dissentNote: string;
  nextBaseTarget: string;
  hypotheses: EarningsHypothesisDelta[];
  applyHypothesisUpdates: boolean;
  idempotencyKey: string;
}

export function SignedDecisionView({ delta }: { delta: EarningsDeltaRecord }) {
  const verdictMeta = delta.verdict ? VERDICT_META[delta.verdict] : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <IconShieldCheck size={15} stroke={1.5} className="text-ink-muted" />
          {verdictMeta ? <Badge variant={verdictMeta.badge}>{verdictMeta.label}</Badge> : null}
          {delta.replayHash ? (
            <Tooltip
              variant="glass"
              content={
                <span className="font-figure text-xs tabular-nums">
                  重放校验摘要：{delta.replayHash.slice(0, 16)}
                </span>
              }
            >
              <span className="cursor-default rounded-pill border border-hairline bg-canvas/55 px-2 py-0.5 text-xs text-ink-muted">
                已签字锚定
              </span>
            </Tooltip>
          ) : null}
        </div>
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          签字 {formatIsoDate(delta.signedAt)}
        </span>
      </div>
      {delta.rationale ? (
        <p className="text-sm leading-relaxed text-ink-primary">{delta.rationale}</p>
      ) : null}
      {delta.dissentNote ? (
        <div className="rounded-panel border border-status-warn/30 bg-status-warn-soft/50 px-3.5 py-2.5 text-xs leading-relaxed text-ink-primary">
          <div className="mb-1 font-medium text-status-warn">保留少数异议</div>
          <div>{delta.dissentNote}</div>
        </div>
      ) : null}
    </div>
  );
}

export function HypothesisDraftList(p: {
  items: readonly EarningsHypothesisDelta[];
  onChangeAt: (idx: number, next: EarningsHypothesisDelta) => void;
}) {
  if (p.items.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-hairline pt-3">
      <div className="text-xs font-medium text-ink-secondary">核心假设复核（可选）</div>
      <div className="divide-y divide-hairline">
        {p.items.map((item, idx) => (
          <div key={item.hypothesisId} className="space-y-2 py-2.5 first:pt-1 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-primary">{item.title}</span>
              <ButtonGroup ariaLabel={`假设判定 ${item.title}`}>
                {HYPOTHESIS_VERDICT_ORDER.map((v) => (
                  <ButtonGroupItem
                    key={v}
                    size="sm"
                    tone={HYPOTHESIS_VERDICT_META[v].tone}
                    selected={item.verdict === v}
                    onClick={() => p.onChangeAt(idx, { ...item, verdict: v })}
                  >
                    {HYPOTHESIS_VERDICT_META[v].label}
                  </ButtonGroupItem>
                ))}
              </ButtonGroup>
            </div>
            {item.verdict !== "unchanged" ? (
              <Input
                value={item.evidence}
                onChange={(e) => p.onChangeAt(idx, { ...item, evidence: e.target.value })}
                aria-label="填写支持该假设判定的财报证据"
                placeholder="填写支持该假设判定的财报证据…"
                className="h-9"
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
