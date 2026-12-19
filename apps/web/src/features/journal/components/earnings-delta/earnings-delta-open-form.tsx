"use client";

import type {
  EarningsDeltaOpenOrUpdateInput,
  EarningsDeltaRecord,
  EarningsFiscalPeriod,
  EarningsSourceStage,
} from "@kanon/core";
import { Button } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import { useState } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";
import { createClientIdempotencyKey } from "../../lib/earnings-delta-api";
import { ComparisonRowsEditor } from "./earnings-delta-comparison-editor";
import {
  buildOpenOrUpdatePayload,
  type ComparisonDraftRow,
  makeEmptyComparisonRow,
  parseOptionalFinite,
  resolveInitialStage,
  toComparisonDraftRows,
} from "./earnings-delta-form-helpers";
import { nextFiscalQuarter } from "./earnings-delta-meta";
import { QuarterAndStageFields, SourceAndSummaryFields } from "./earnings-delta-open-fields";

interface OpenFormDraft {
  fiscalYear: string;
  fiscalPeriod: EarningsFiscalPeriod;
  stage: EarningsSourceStage;
  sourceLabel: string;
  summary: string;
  nextBaseTarget: string;
  rows: ComparisonDraftRow[];
  nextSeed: number;
  idempotencyKey: string;
}

function createInitialDraft(
  target?: EarningsDeltaRecord,
  previous?: EarningsDeltaRecord | null,
): OpenFormDraft {
  const next = nextFiscalQuarter(previous);
  return {
    fiscalYear: target ? String(target.fiscalYear) : next.fiscalYear,
    fiscalPeriod: target?.fiscalPeriod ?? next.fiscalPeriod,
    stage: resolveInitialStage(target),
    sourceLabel: "",
    summary: "",
    nextBaseTarget:
      target?.postDelta.nextBaseTarget != null ? String(target.postDelta.nextBaseTarget) : "",
    rows: target ? toComparisonDraftRows(target.comparisons) : [],
    nextSeed: target ? target.comparisons.length + 1 : 1,
    idempotencyKey: createClientIdempotencyKey("ed_open"),
  };
}

function isOpenDraftValid(draft: OpenFormDraft) {
  const yearNum = numberFieldValue(draft.fiscalYear);
  const parsedTarget = parseOptionalFinite(draft.nextBaseTarget);
  const validYear = Number.isInteger(yearNum) && yearNum >= 1990 && yearNum <= 2100;
  const validTarget =
    draft.nextBaseTarget.trim() === "" || (parsedTarget !== null && parsedTarget > 0);
  const validRows = draft.rows.every((row) =>
    [row.actual, row.teamForecast].every((raw) => !raw.trim() || parseOptionalFinite(raw) !== null),
  );
  const ok = validRows && validYear && validTarget && draft.sourceLabel.trim().length > 0;
  return { ok, yearNum, parsedTarget };
}

function OpenFormActions(p: {
  isAppend: boolean;
  busy: boolean;
  canSubmit: boolean;
  onCancel?: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-2 border-t border-hairline pt-3">
      {p.onCancel ? (
        <Button variant="ghost" size="sm" onClick={p.onCancel}>
          取消
        </Button>
      ) : null}
      <Button
        variant="primary"
        size="sm"
        loading={p.busy}
        disabled={!p.canSubmit}
        onClick={p.onSubmit}
      >
        <IconCheck size={14} stroke={1.5} />
        <span>{p.isAppend ? "追加阶段修订" : "创建本季变更单"}</span>
      </Button>
    </div>
  );
}

function useOpenFormController(
  appendTarget: EarningsDeltaRecord | undefined,
  previous: EarningsDeltaRecord | null | undefined,
  busy: boolean,
  onSubmit: (input: EarningsDeltaOpenOrUpdateInput) => Promise<boolean>,
) {
  const [draft, setDraft] = useState<OpenFormDraft>(() =>
    createInitialDraft(appendTarget, previous),
  );
  const patch = (next: Partial<OpenFormDraft>) =>
    setDraft((prev) => ({
      ...prev,
      ...next,
      idempotencyKey: createClientIdempotencyKey("ed_open"),
    }));
  const check = isOpenDraftValid(draft);
  const canSubmit = check.ok && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    const payload = buildOpenOrUpdatePayload({
      target: appendTarget,
      yearNum: check.yearNum,
      fiscalPeriod: draft.fiscalPeriod,
      stage: draft.stage,
      sourceLabel: draft.sourceLabel,
      summary: draft.summary,
      parsedTarget: check.parsedTarget,
      rows: draft.rows,
      idempotencyKey: draft.idempotencyKey,
    });
    if (await onSubmit(payload)) patch({});
  };

  return { draft, patch, canSubmit, submit };
}

export interface EarningsDeltaOpenFormProps {
  appendTarget?: EarningsDeltaRecord;
  previous?: EarningsDeltaRecord | null;
  busy: boolean;
  onCancel?: () => void;
  onSubmit: (input: EarningsDeltaOpenOrUpdateInput) => Promise<boolean>;
}

export function EarningsDeltaOpenForm(props: EarningsDeltaOpenFormProps) {
  const { draft, patch, canSubmit, submit } = useOpenFormController(
    props.appendTarget,
    props.previous,
    props.busy,
    props.onSubmit,
  );
  return (
    <div className="space-y-4">
      <QuarterAndStageFields
        appendTarget={props.appendTarget}
        fiscalYear={draft.fiscalYear}
        fiscalPeriod={draft.fiscalPeriod}
        stage={draft.stage}
        onFiscalYear={(fiscalYear) => patch({ fiscalYear })}
        onFiscalPeriod={(fiscalPeriod) => patch({ fiscalPeriod })}
        onStage={(stage) => patch({ stage })}
      />
      <SourceAndSummaryFields
        sourceLabel={draft.sourceLabel}
        nextBaseTarget={draft.nextBaseTarget}
        summary={draft.summary}
        onSourceLabel={(sourceLabel) => patch({ sourceLabel })}
        onNextBaseTarget={(nextBaseTarget) => patch({ nextBaseTarget })}
        onSummary={(summary) => patch({ summary })}
      />
      <ComparisonRowsEditor
        rows={draft.rows}
        onAdd={() =>
          patch({
            rows: [...draft.rows, makeEmptyComparisonRow(draft.nextSeed)],
            nextSeed: draft.nextSeed + 1,
          })
        }
        onUpdate={(rowId, next) =>
          patch({ rows: draft.rows.map((r) => (r.rowId === rowId ? next : r)) })
        }
        onRemove={(rowId) => patch({ rows: draft.rows.filter((r) => r.rowId !== rowId) })}
      />
      <OpenFormActions
        isAppend={Boolean(props.appendTarget)}
        busy={props.busy}
        canSubmit={canSubmit}
        onCancel={props.onCancel}
        onSubmit={() => void submit()}
      />
    </div>
  );
}
