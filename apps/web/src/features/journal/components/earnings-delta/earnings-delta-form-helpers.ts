import type {
  EarningsComparisonItem,
  EarningsDeltaOpenOrUpdateInput,
  EarningsDeltaRecord,
  EarningsDeltaSignInput,
  EarningsDeltaVerdict,
  EarningsFiscalPeriod,
  EarningsHypothesisDelta,
  EarningsSourceStage,
} from "@kanon/core";
import { numberFieldValue } from "@/shared/lib/input-values";
import { nextAvailableStage } from "./earnings-delta-meta";

export interface ComparisonDraftRow {
  rowId: string;
  metric: string;
  unit: string;
  actual: string;
  teamForecast: string;
  managementGuidance: string;
  guidanceVerdict: EarningsComparisonItem["guidanceVerdict"];
}

export function makeEmptyComparisonRow(seed: number): ComparisonDraftRow {
  return {
    rowId: `cmp_${seed}`,
    metric: "",
    unit: "",
    actual: "",
    teamForecast: "",
    managementGuidance: "",
    guidanceVerdict: "untracked",
  };
}

export function toComparisonDraftRows(
  items: readonly EarningsComparisonItem[],
): ComparisonDraftRow[] {
  return items.map((item, idx) => ({
    rowId: `cmp_${idx}`,
    metric: item.metric,
    unit: item.unit,
    actual: item.actual === null ? "" : String(item.actual),
    teamForecast: item.teamForecast === null ? "" : String(item.teamForecast),
    managementGuidance: item.managementGuidance ?? "",
    guidanceVerdict: item.guidanceVerdict,
  }));
}

export function parseOptionalFinite(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = numberFieldValue(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function resolveInitialStage(appendTarget?: EarningsDeltaRecord): EarningsSourceStage {
  if (!appendTarget) return "press_release";
  if (appendTarget.status === "signed") {
    return nextAvailableStage(appendTarget.latestStage) ?? "restatement";
  }
  return nextAvailableStage(appendTarget.latestStage) ?? appendTarget.latestStage;
}

function buildComparisonsPayload(rows: readonly ComparisonDraftRow[]): EarningsComparisonItem[] {
  const valid: EarningsComparisonItem[] = [];
  for (const row of rows) {
    const metric = row.metric.trim();
    if (!metric) continue;
    const guidance = row.managementGuidance.trim();
    valid.push({
      metric,
      unit: row.unit.trim(),
      basis: "unspecified",
      actual: parseOptionalFinite(row.actual),
      teamForecast: parseOptionalFinite(row.teamForecast),
      managementGuidance: guidance ? guidance : null,
      guidanceVerdict: row.guidanceVerdict,
      note: "",
    });
  }
  return valid;
}

export function buildOpenOrUpdatePayload(params: {
  target?: EarningsDeltaRecord;
  yearNum: number;
  fiscalPeriod: EarningsFiscalPeriod;
  stage: EarningsSourceStage;
  sourceLabel: string;
  summary: string;
  parsedTarget: number | null;
  rows: readonly ComparisonDraftRow[];
  idempotencyKey: string;
}): EarningsDeltaOpenOrUpdateInput {
  const { target, parsedTarget } = params;
  const postDelta =
    parsedTarget !== null
      ? {
          nextBaseTarget: parsedTarget,
          targetDeltaPct: null,
          hypothesisUpdates: target?.postDelta.hypothesisUpdates ?? [],
          kpiLinks: target?.postDelta.kpiLinks ?? [],
          guidanceVerdictIds: target?.postDelta.guidanceVerdictIds ?? [],
        }
      : undefined;
  return {
    op: "open_or_update",
    fiscalYear: params.yearNum,
    fiscalPeriod: params.fiscalPeriod,
    stage: params.stage,
    sourceLabel: params.sourceLabel.trim(),
    summary: params.summary.trim(),
    comparisons: buildComparisonsPayload(params.rows),
    ...(postDelta ? { postDelta } : {}),
    idempotencyKey: params.idempotencyKey,
  };
}

export function initHypothesisDrafts(delta: EarningsDeltaRecord): EarningsHypothesisDelta[] {
  const existing = new Map(delta.postDelta.hypothesisUpdates.map((u) => [u.hypothesisId, u]));
  return delta.preSnapshot.hypotheses.map((h) => {
    const found = existing.get(h.id);
    return (
      found ?? {
        hypothesisId: h.id,
        title: h.title,
        verdict: "unchanged",
        evidence: "",
      }
    );
  });
}

export function collectChangedHypotheses(
  items: readonly EarningsHypothesisDelta[],
): EarningsHypothesisDelta[] {
  return items
    .filter((h) => h.verdict !== "unchanged" || h.evidence.trim().length > 0)
    .map((h) => ({ ...h, evidence: h.evidence.trim() }));
}

export function buildSignPayload(params: {
  delta: EarningsDeltaRecord;
  verdict: EarningsDeltaVerdict;
  rationale: string;
  dissentNote: string;
  parsedTarget: number | null;
  hypothesisUpdates: readonly EarningsHypothesisDelta[];
  applyHypothesisUpdates: boolean;
  idempotencyKey: string;
}): EarningsDeltaSignInput {
  const { delta, parsedTarget, hypothesisUpdates } = params;
  const hasPostOverrides = parsedTarget !== null || hypothesisUpdates.length > 0;
  const postDelta = hasPostOverrides
    ? {
        nextBaseTarget: parsedTarget ?? delta.postDelta.nextBaseTarget,
        targetDeltaPct: null,
        hypothesisUpdates:
          hypothesisUpdates.length > 0 ? [...hypothesisUpdates] : delta.postDelta.hypothesisUpdates,
        kpiLinks: delta.postDelta.kpiLinks,
        guidanceVerdictIds: delta.postDelta.guidanceVerdictIds,
      }
    : undefined;
  return {
    op: "sign",
    deltaId: delta.id,
    verdict: params.verdict,
    rationale: params.rationale.trim(),
    dissentNote: params.verdict === "dissent" ? params.dissentNote.trim() : "",
    ...(postDelta ? { postDelta } : {}),
    applyHypothesisUpdates: params.applyHypothesisUpdates && hypothesisUpdates.length > 0,
    expectedRevisionCount: delta.revisions.length,
    idempotencyKey: params.idempotencyKey,
  };
}
