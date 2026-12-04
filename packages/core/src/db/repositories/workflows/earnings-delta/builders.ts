import {
  EARNINGS_DELTA_FORMULA_VERSION,
  type EarningsDeltaOpenOrUpdateInput,
  type EarningsDeltaRecord,
  type EarningsDeltaSignInput,
  type EarningsPostDelta,
  type EarningsPreSnapshot,
  type EarningsRevisionEntry,
  type EarningsSignReceipt,
  type EarningsSourceStage,
} from "../../../../contracts/earnings";
import type { ThesisDetail } from "../../../../schemas/research";
import {
  computeEarningsDeltaReplayHash,
  computeOpenRequestDigest,
  computeSignRequestDigest,
  type EarningsDeltaRow,
  stageRank,
} from "./helpers";

const EMPTY_POST: EarningsPostDelta = {
  nextBaseTarget: null,
  targetDeltaPct: null,
  hypothesisUpdates: [],
  kpiLinks: [],
  guidanceVerdictIds: [],
};

export function computePostDelta(
  incoming: EarningsPostDelta | undefined,
  priorBaseTarget: number,
  existing?: EarningsPostDelta,
): EarningsPostDelta {
  const base = incoming ?? existing ?? EMPTY_POST;
  let targetDeltaPct: number | null = null;
  if (base.nextBaseTarget !== null && Number.isFinite(priorBaseTarget) && priorBaseTarget > 0) {
    const rawPct = ((base.nextBaseTarget - priorBaseTarget) / priorBaseTarget) * 100;
    if (Number.isFinite(rawPct)) targetDeltaPct = Math.round(rawPct * 100) / 100;
  }
  return { ...base, targetDeltaPct };
}

export const buildPreSnapshotFromThesis = (
  thesis: ThesisDetail,
  frozen: ReadonlyArray<{ id: string; label: string }>,
  capturedAt: string,
): EarningsPreSnapshot => ({
  capturedAt,
  currentPrice: thesis.currentPrice,
  priorBaseTarget: thesis.valuation.base.targetPrice,
  scenarioProbs: {
    bear: thesis.valuation.bear.probability,
    base: thesis.valuation.base.probability,
    bull: thesis.valuation.bull.probability,
  },
  hypotheses: thesis.hypotheses.map(({ id, title, status, metricLabel, threshold }) => ({
    id,
    title,
    status,
    metricLabel,
    threshold,
  })),
  preForecastFrozen: frozen.length > 0,
  frozenForecastIds: frozen.map((f) => f.id),
  frozenForecastQuestions: frozen.map((f) => f.label),
});

export const buildRevisionEntry = (
  input: EarningsDeltaOpenOrUpdateInput,
  recordedBy: string,
  recordedAt: string,
): EarningsRevisionEntry => ({
  stage: input.stage,
  sourceLabel: input.sourceLabel.trim(),
  accession: input.accession ?? null,
  sourceUrl: input.sourceUrl ?? null,
  summary: input.summary.trim(),
  recordedAt,
  recordedBy,
  idempotencyKey: input.idempotencyKey,
  requestDigest: computeOpenRequestDigest(input, recordedBy),
});

const REOPEN_RESET = {
  status: "open" as const,
  verdict: null,
  rationale: "",
  dissentNote: "",
  signedBy: null,
  signedAt: null,
  replayHash: null,
  signIdempotencyKey: null,
};

export const buildDeltaUpdatePatch = (
  existing: EarningsDeltaRow,
  input: EarningsDeltaOpenOrUpdateInput,
  revision: EarningsRevisionEntry,
  now: Date,
) => ({
  latestStage:
    stageRank(input.stage) >= stageRank(existing.latestStage)
      ? input.stage
      : (existing.latestStage as EarningsSourceStage),
  revisionsJson: [...existing.revisionsJson, revision],
  comparisonsJson: input.comparisons !== undefined ? input.comparisons : existing.comparisonsJson,
  postDeltaJson: computePostDelta(
    input.postDelta,
    existing.preSnapshotJson.priorBaseTarget,
    existing.postDeltaJson,
  ),
  openIdempotencyKey: input.idempotencyKey,
  updatedAt: now,
  ...(existing.status === "signed" ? REOPEN_RESET : {}),
});

export const mapEarningsDeltaRow = (r: EarningsDeltaRow): EarningsDeltaRecord => ({
  id: r.id,
  thesisId: r.thesisId,
  fiscalYear: r.fiscalYear,
  fiscalPeriod: r.fiscalPeriod,
  status: r.status,
  latestStage: r.latestStage,
  preSnapshot: r.preSnapshotJson,
  revisions: r.revisionsJson,
  comparisons: r.comparisonsJson,
  postDelta: r.postDeltaJson,
  verdict: r.verdict ?? null,
  rationale: r.rationale,
  dissentNote: r.dissentNote,
  signedBy: r.signedBy ?? null,
  signedAt: r.signedAt ? r.signedAt.toISOString() : null,
  replayHash: r.replayHash ?? null,
  signHistory: r.signHistoryJson ?? [],
  formulaVersion: r.formulaVersion,
  openIdempotencyKey: r.openIdempotencyKey ?? null,
  signIdempotencyKey: r.signIdempotencyKey ?? null,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

function buildSignReceiptEntry(p: {
  existing: EarningsDeltaRow;
  input: EarningsDeltaSignInput;
  userId: string;
  now: Date;
  replayHash: string;
  appliedHypothesisCount: number;
}): EarningsSignReceipt {
  return {
    idempotencyKey: p.input.idempotencyKey,
    revisionCount: p.existing.revisionsJson.length,
    latestStage: p.existing.latestStage,
    verdict: p.input.verdict,
    rationale: p.input.rationale.trim(),
    dissentNote: p.input.dissentNote.trim(),
    replayHash: p.replayHash,
    signedBy: p.userId,
    signedAt: p.now.toISOString(),
    applyHypothesisUpdates: p.input.applyHypothesisUpdates,
    appliedHypothesisCount: p.appliedHypothesisCount,
    requestDigest: computeSignRequestDigest(p.input, p.userId),
  };
}

function buildSignAuditMeta(
  existing: EarningsDeltaRow,
  thesisId: string,
  input: EarningsDeltaSignInput,
  replayHash: string,
  appliedHypothesisCount: number,
) {
  return {
    verdict: input.verdict,
    formulaVersion: EARNINGS_DELTA_FORMULA_VERSION,
    thesisId,
    fiscalYear: existing.fiscalYear,
    fiscalPeriod: existing.fiscalPeriod,
    latestStage: existing.latestStage,
    replayHash,
    idempotencyKey: input.idempotencyKey,
    appliedHypothesisCount,
  };
}

export function buildSignWritePayload(p: {
  existing: EarningsDeltaRow;
  thesisId: string;
  userId: string;
  input: EarningsDeltaSignInput;
  now: Date;
  appliedHypothesisCount: number;
}) {
  const { existing, thesisId, userId, input, now, appliedHypothesisCount } = p;
  const postDelta = computePostDelta(
    input.postDelta,
    existing.preSnapshotJson.priorBaseTarget,
    existing.postDeltaJson,
  );
  const rationale = input.rationale.trim();
  const dissentNote = input.dissentNote.trim();
  const replayHash = computeEarningsDeltaReplayHash({
    formulaVersion: EARNINGS_DELTA_FORMULA_VERSION,
    thesisId,
    fiscalYear: existing.fiscalYear,
    fiscalPeriod: existing.fiscalPeriod,
    preSnapshot: existing.preSnapshotJson,
    revisions: existing.revisionsJson,
    comparisons: existing.comparisonsJson,
    postDelta,
    verdict: input.verdict,
    rationale,
    dissentNote,
    signedBy: userId,
  });
  const receipt = buildSignReceiptEntry({ ...p, replayHash });
  return {
    setValues: {
      verdict: input.verdict,
      formulaVersion: EARNINGS_DELTA_FORMULA_VERSION,
      status: "signed" as const,
      postDeltaJson: postDelta,
      rationale,
      dissentNote,
      signedBy: userId,
      signedAt: now,
      replayHash,
      signHistoryJson: [...existing.signHistoryJson, receipt],
      signIdempotencyKey: input.idempotencyKey,
      updatedAt: now,
    },
    auditMeta: buildSignAuditMeta(existing, thesisId, input, replayHash, appliedHypothesisCount),
  };
}
