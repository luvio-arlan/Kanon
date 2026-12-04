import crypto from "node:crypto";
import {
  EARNINGS_DELTA_FORMULA_VERSION,
  type EarningsComparisonItem,
  type EarningsDeltaOpenOrUpdateInput,
  type EarningsDeltaSignInput,
  type EarningsDeltaVerdict,
  type EarningsFiscalPeriod,
  type EarningsPostDelta,
  type EarningsPreSnapshot,
  type EarningsRevisionEntry,
  type EarningsSourceStage,
} from "../../../../contracts/earnings";
import type { earningsDeltasTable } from "../../../schema";

export type EarningsDeltaErrorCode =
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "ALREADY_SIGNED"
  | "INVALID_STAGE"
  | "IDEMPOTENCY_CONFLICT"
  | "STALE_REVISION"
  | "INVALID_HYPOTHESIS";

export class EarningsDeltaError extends Error {
  readonly code: EarningsDeltaErrorCode;
  readonly status: number;
  constructor(code: EarningsDeltaErrorCode, message: string, status: number) {
    super(message);
    this.name = "EarningsDeltaError";
    this.code = code;
    this.status = status;
  }
}

export type EarningsDeltaRow = typeof earningsDeltasTable.$inferSelect;

const STAGE_RANKS: Record<EarningsSourceStage, number> = {
  press_release: 1,
  filing_10q_10k: 2,
  restatement: 3,
};
export const stageRank = (stage: EarningsSourceStage): number => STAGE_RANKS[stage];

function canonicalizeJsonValue(val: unknown): unknown {
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.map(canonicalizeJsonValue);
  if (val === null || typeof val !== "object") return val;
  const rec = val as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => [k, canonicalizeJsonValue(rec[k])]),
  );
}

const sha256Canonical = (val: unknown): string =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify(canonicalizeJsonValue(val)))
    .digest("hex");

export interface EarningsDeltaReplayHashInput {
  formulaVersion?: string;
  thesisId: string;
  fiscalYear: number;
  fiscalPeriod: EarningsFiscalPeriod;
  preSnapshot: EarningsPreSnapshot;
  revisions: EarningsRevisionEntry[];
  comparisons: EarningsComparisonItem[];
  postDelta: EarningsPostDelta;
  verdict: EarningsDeltaVerdict;
  rationale: string;
  dissentNote: string;
  signedBy: string;
}

export const computeEarningsDeltaReplayHash = (input: EarningsDeltaReplayHashInput): string =>
  sha256Canonical({
    ...input,
    formulaVersion: input.formulaVersion ?? EARNINGS_DELTA_FORMULA_VERSION,
  });

export const computeOpenRequestDigest = (
  input: EarningsDeltaOpenOrUpdateInput,
  userId: string,
): string =>
  sha256Canonical({
    userId,
    fiscalYear: input.fiscalYear,
    fiscalPeriod: input.fiscalPeriod,
    stage: input.stage,
    sourceLabel: input.sourceLabel.trim(),
    accession: input.accession ?? null,
    sourceUrl: input.sourceUrl ?? null,
    summary: input.summary.trim(),
    comparisons: input.comparisons,
    postDelta: input.postDelta,
  });

export const computeSignRequestDigest = (input: EarningsDeltaSignInput, userId: string): string =>
  sha256Canonical({
    userId,
    deltaId: input.deltaId,
    verdict: input.verdict,
    rationale: input.rationale.trim(),
    dissentNote: input.dissentNote.trim(),
    postDelta: input.postDelta,
    applyHypothesisUpdates: input.applyHypothesisUpdates,
  });

export const computeEventLockKey = (tid: string, fy: number, fp: EarningsFiscalPeriod): number =>
  crypto.createHash("sha256").update(`earnings_delta:${tid}:${fy}:${fp}`).digest().readInt32BE(0);

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const rec = err as { code?: unknown; cause?: { code?: unknown } };
  return rec.code === "23505" || rec.cause?.code === "23505";
}
