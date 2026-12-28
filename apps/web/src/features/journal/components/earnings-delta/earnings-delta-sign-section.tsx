"use client";

import type { EarningsDeltaRecord, EarningsDeltaSignInput } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, DisciplineSwitch, Input, Textarea } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import { useState } from "react";
import { createClientIdempotencyKey } from "../../lib/earnings-delta-api";
import {
  buildSignPayload,
  collectChangedHypotheses,
  initHypothesisDrafts,
  parseOptionalFinite,
} from "./earnings-delta-form-helpers";
import { VERDICT_META, VERDICT_ORDER } from "./earnings-delta-meta";
import {
  HypothesisDraftList,
  type SignDraft,
  SignedDecisionView,
} from "./earnings-delta-sign-parts";

function createSignDraft(delta: EarningsDeltaRecord): SignDraft {
  return {
    verdict: delta.verdict ?? "maintain",
    rationale: delta.rationale,
    dissentNote: delta.dissentNote,
    nextBaseTarget:
      delta.postDelta.nextBaseTarget != null ? String(delta.postDelta.nextBaseTarget) : "",
    hypotheses: initHypothesisDrafts(delta),
    applyHypothesisUpdates: delta.postDelta.hypothesisUpdates.length > 0,
    idempotencyKey: createClientIdempotencyKey("ed_sign"),
  };
}

function RationaleAndTargetRow(p: {
  rationale: string;
  nextBaseTarget: string;
  onRationale: (v: string) => void;
  onNextBaseTarget: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 @md:grid-cols-3">
      <div className="space-y-1.5 @md:col-span-2">
        <label htmlFor="ed-rationale" className="text-xs text-ink-muted">
          签字理由
        </label>
        <Textarea
          id="ed-rationale"
          value={p.rationale}
          onChange={(e) => p.onRationale(e.target.value)}
          placeholder="写明本季财报后的核心判断依据（至少 4 字）…"
          className="min-h-[88px]"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="ed-sign-target" className="text-xs text-ink-muted">
          新中性目标价（可选）
        </label>
        <Input
          id="ed-sign-target"
          type="text"
          inputMode="decimal"
          step="any"
          min="0"
          value={p.nextBaseTarget}
          onChange={(e) => p.onNextBaseTarget(e.target.value)}
          placeholder="留空保持不变"
        />
      </div>
    </div>
  );
}

function DissentField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="ed-dissent" className="text-xs text-status-warn">
        少数异议依据
      </label>
      <Textarea
        id="ed-dissent"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="记录反对多数共识的核心证据与触发观察点（至少 4 字）…"
        className="min-h-[76px]"
      />
    </div>
  );
}

function SignFormBody(p: {
  draft: SignDraft;
  hasHypothesisUpdates: boolean;
  onPatch: (next: Partial<SignDraft>) => void;
}) {
  const { draft, onPatch } = p;
  return (
    <>
      <ButtonGroup equalWidth ariaLabel="变更单签字结论" className="w-full">
        {VERDICT_ORDER.map((v) => (
          <ButtonGroupItem
            key={v}
            tone={VERDICT_META[v].tone}
            showDot
            selected={draft.verdict === v}
            onClick={() => onPatch({ verdict: v })}
          >
            {VERDICT_META[v].label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <RationaleAndTargetRow
        rationale={draft.rationale}
        nextBaseTarget={draft.nextBaseTarget}
        onRationale={(rationale) => onPatch({ rationale })}
        onNextBaseTarget={(nextBaseTarget) => onPatch({ nextBaseTarget })}
      />
      {draft.verdict === "dissent" ? (
        <DissentField
          value={draft.dissentNote}
          onChange={(dissentNote) => onPatch({ dissentNote })}
        />
      ) : null}
      <HypothesisDraftList
        items={draft.hypotheses}
        onChangeAt={(idx, next) =>
          onPatch({ hypotheses: draft.hypotheses.map((h, i) => (i === idx ? next : h)) })
        }
      />
      {p.hasHypothesisUpdates ? (
        <DisciplineSwitch
          compact
          isSelected={draft.applyHypothesisUpdates}
          onChange={(applyHypothesisUpdates) => onPatch({ applyHypothesisUpdates })}
          label="签字时同步更新核心假设状态"
        />
      ) : null}
    </>
  );
}

function validateSignDraft(draft: SignDraft, busy: boolean) {
  const parsedTarget = parseOptionalFinite(draft.nextBaseTarget);
  const validTarget =
    draft.nextBaseTarget.trim() === "" || (parsedTarget !== null && parsedTarget > 0);
  const validDissent = draft.verdict !== "dissent" || draft.dissentNote.trim().length >= 4;
  const canSign = draft.rationale.trim().length >= 4 && validDissent && validTarget && !busy;
  return { canSign, parsedTarget };
}

function useSignController(
  delta: EarningsDeltaRecord,
  busy: boolean,
  onSign: (input: EarningsDeltaSignInput) => Promise<boolean>,
) {
  const [draft, setDraft] = useState<SignDraft>(() => createSignDraft(delta));
  const patch = (next: Partial<SignDraft>) =>
    setDraft((prev) => ({
      ...prev,
      ...next,
      idempotencyKey: createClientIdempotencyKey("ed_sign"),
    }));
  const { canSign, parsedTarget } = validateSignDraft(draft, busy);
  const changedHypotheses = collectChangedHypotheses(draft.hypotheses);
  const hasHypothesisUpdates =
    delta.postDelta.hypothesisUpdates.length > 0 || changedHypotheses.length > 0;
  const submit = async () => {
    if (!canSign) return;
    const payload = buildSignPayload({
      delta,
      verdict: draft.verdict,
      rationale: draft.rationale,
      dissentNote: draft.dissentNote,
      parsedTarget,
      hypothesisUpdates: changedHypotheses,
      applyHypothesisUpdates: draft.applyHypothesisUpdates,
      idempotencyKey: draft.idempotencyKey,
    });
    if (await onSign(payload)) patch({});
  };
  return { draft, patch, canSign, hasHypothesisUpdates, submit };
}

export interface EarningsDeltaSignSectionProps {
  delta: EarningsDeltaRecord;
  busy: boolean;
  onSign: (input: EarningsDeltaSignInput) => Promise<boolean>;
}

export function EarningsDeltaSignSection({ delta, busy, onSign }: EarningsDeltaSignSectionProps) {
  const s = useSignController(delta, busy, onSign);
  if (delta.status === "signed") {
    return (
      <section className="space-y-3 border-t border-hairline pt-5">
        <h3 className="text-xs font-semibold tracking-wide text-ink-muted">待决定</h3>
        <SignedDecisionView delta={delta} />
      </section>
    );
  }
  return (
    <section className="space-y-4 border-t border-hairline pt-5">
      <h3 className="text-xs font-semibold tracking-wide text-ink-muted">待决定</h3>
      <SignFormBody
        draft={s.draft}
        hasHypothesisUpdates={s.hasHypothesisUpdates}
        onPatch={s.patch}
      />
      <div className="flex justify-end border-t border-hairline pt-3">
        <Button
          variant="primary"
          size="sm"
          loading={busy}
          disabled={!s.canSign}
          onClick={() => void s.submit()}
        >
          <IconCheck size={14} stroke={1.5} />
          <span>签字定稿</span>
        </Button>
      </div>
    </section>
  );
}
