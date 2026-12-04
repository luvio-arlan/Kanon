import { z } from "zod";
import { HypothesisStatusSchema } from "../../schemas/thesis";

export const EARNINGS_DELTA_FORMULA_VERSION = "earnings-delta/1";

export const EarningsFiscalPeriodSchema = z.enum(["Q1", "Q2", "Q3", "Q4", "FY"]);
export type EarningsFiscalPeriod = z.infer<typeof EarningsFiscalPeriodSchema>;

export const EarningsSourceStageSchema = z.enum(["press_release", "filing_10q_10k", "restatement"]);
export type EarningsSourceStage = z.infer<typeof EarningsSourceStageSchema>;

export const EarningsDeltaVerdictSchema = z.enum(["upgrade", "downgrade", "maintain", "dissent"]);
export type EarningsDeltaVerdict = z.infer<typeof EarningsDeltaVerdictSchema>;

export const EarningsDeltaStatusSchema = z.enum(["open", "signed"]);
export type EarningsDeltaStatus = z.infer<typeof EarningsDeltaStatusSchema>;

export const EarningsRevisionEntrySchema = z.object({
  stage: EarningsSourceStageSchema,
  sourceLabel: z.string().trim().min(1).max(160),
  accession: z.string().trim().max(40).nullable().optional(),
  sourceUrl: z.string().trim().max(500).nullable().optional(),
  summary: z.string().trim().max(1500),
  recordedAt: z.string().min(1),
  recordedBy: z.string().min(1),
  idempotencyKey: z.string().trim().min(4).max(120),
  requestDigest: z.string().min(1).optional(),
});
export type EarningsRevisionEntry = z.infer<typeof EarningsRevisionEntrySchema>;

export const EarningsSignReceiptSchema = z.object({
  idempotencyKey: z.string().min(4).max(120),
  revisionCount: z.number().int().min(1),
  latestStage: EarningsSourceStageSchema,
  verdict: EarningsDeltaVerdictSchema,
  rationale: z.string(),
  dissentNote: z.string(),
  replayHash: z.string().min(1),
  signedBy: z.string().min(1),
  signedAt: z.string().min(1),
  applyHypothesisUpdates: z.boolean(),
  appliedHypothesisCount: z.number().int().min(0),
  requestDigest: z.string().min(1),
});
export type EarningsSignReceipt = z.infer<typeof EarningsSignReceiptSchema>;

export const EarningsPreSnapshotSchema = z.object({
  capturedAt: z.string().min(1),
  currentPrice: z.number().finite(),
  priorBaseTarget: z.number().finite(),
  scenarioProbs: z.object({
    bear: z.number().finite(),
    base: z.number().finite(),
    bull: z.number().finite(),
  }),
  hypotheses: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string(),
      status: HypothesisStatusSchema,
      metricLabel: z.string(),
      threshold: z.string(),
    }),
  ),
  preForecastFrozen: z.boolean(),
  frozenForecastIds: z.array(z.string()),
  frozenForecastQuestions: z.array(z.string()),
});
export type EarningsPreSnapshot = z.infer<typeof EarningsPreSnapshotSchema>;

export const EarningsComparisonItemSchema = z.object({
  metric: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(40).default(""),
  basis: z.enum(["gaap", "non_gaap", "unspecified"]).default("unspecified"),
  actual: z.number().finite().nullable(),
  teamForecast: z.number().finite().nullable(),
  managementGuidance: z.string().trim().max(200).nullable(),
  guidanceCommitmentId: z.string().trim().max(80).nullable().optional(),
  guidanceVerdict: z.enum(["beat", "inline", "miss", "untracked"]).default("untracked"),
  note: z.string().trim().max(500).default(""),
});
export type EarningsComparisonItem = z.infer<typeof EarningsComparisonItemSchema>;

export const EarningsHypothesisDeltaSchema = z.object({
  hypothesisId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  verdict: z.enum(["strengthened", "unchanged", "weakened"]),
  evidence: z.string().trim().max(600).default(""),
});
export type EarningsHypothesisDelta = z.infer<typeof EarningsHypothesisDeltaSchema>;

export const EarningsPostDeltaSchema = z.object({
  nextBaseTarget: z.number().finite().positive().max(1_000_000_000).nullable().default(null),
  targetDeltaPct: z.number().finite().nullable().default(null),
  hypothesisUpdates: z.array(EarningsHypothesisDeltaSchema).max(10).default([]),
  kpiLinks: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  guidanceVerdictIds: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
});
export type EarningsPostDelta = z.infer<typeof EarningsPostDeltaSchema>;

export const EarningsDeltaRecordSchema = z.object({
  id: z.string().min(1),
  thesisId: z.string().min(1),
  fiscalYear: z.number().int().min(1990).max(2100),
  fiscalPeriod: EarningsFiscalPeriodSchema,
  status: EarningsDeltaStatusSchema,
  latestStage: EarningsSourceStageSchema,
  preSnapshot: EarningsPreSnapshotSchema,
  revisions: z.array(EarningsRevisionEntrySchema),
  comparisons: z.array(EarningsComparisonItemSchema),
  postDelta: EarningsPostDeltaSchema,
  verdict: EarningsDeltaVerdictSchema.nullable(),
  rationale: z.string(),
  dissentNote: z.string(),
  signedBy: z.string().nullable(),
  signedAt: z.string().nullable(),
  replayHash: z.string().nullable(),
  signHistory: z.array(EarningsSignReceiptSchema).default([]),
  formulaVersion: z.string().min(1),
  openIdempotencyKey: z.string().nullable(),
  signIdempotencyKey: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type EarningsDeltaRecord = z.infer<typeof EarningsDeltaRecordSchema>;

export const EarningsDeltaOpenOrUpdateSchema = z.object({
  op: z.literal("open_or_update"),
  fiscalYear: z.number().int().min(1990).max(2100),
  fiscalPeriod: EarningsFiscalPeriodSchema,
  stage: EarningsSourceStageSchema.default("press_release"),
  sourceLabel: z.string().trim().min(1).max(160),
  accession: z.string().trim().max(40).nullable().optional(),
  sourceUrl: z.string().trim().max(500).nullable().optional(),
  summary: z.string().trim().max(1500).default(""),
  comparisons: z.array(EarningsComparisonItemSchema).max(30).optional(),
  postDelta: EarningsPostDeltaSchema.optional(),
  idempotencyKey: z.string().trim().min(4).max(120),
});
export type EarningsDeltaOpenOrUpdateInput = z.infer<typeof EarningsDeltaOpenOrUpdateSchema>;

export const EarningsDeltaSignSchema = z
  .object({
    op: z.literal("sign"),
    deltaId: z.string().trim().min(1).max(80),
    verdict: EarningsDeltaVerdictSchema,
    rationale: z.string().trim().min(4).max(2000),
    dissentNote: z.string().trim().max(1500).default(""),
    postDelta: EarningsPostDeltaSchema.optional(),
    applyHypothesisUpdates: z.boolean().default(false),
    expectedRevisionCount: z.number().int().min(1).max(100).optional(),
    idempotencyKey: z.string().trim().min(4).max(120),
  })
  .superRefine((val, ctx) => {
    if (val.verdict === "dissent" && val.dissentNote.trim().length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dissentNote"],
        message: "保留少数派异议时请写明异议核心依据（至少 4 个字符）。",
      });
    }
  });
export type EarningsDeltaSignInput = z.infer<typeof EarningsDeltaSignSchema>;

export const EarningsDeltaPostRequestSchema = z.discriminatedUnion("op", [
  EarningsDeltaOpenOrUpdateSchema,
  EarningsDeltaSignSchema,
]);
export type EarningsDeltaPostRequest = z.infer<typeof EarningsDeltaPostRequestSchema>;

export const EarningsDeltaListResponseSchema = z.object({
  deltas: z.array(EarningsDeltaRecordSchema),
});
export type EarningsDeltaListResponse = z.infer<typeof EarningsDeltaListResponseSchema>;

export const EarningsDeltaMutationResponseSchema = z.object({
  delta: EarningsDeltaRecordSchema,
  idempotentReplay: z.boolean(),
});
export type EarningsDeltaMutationResponse = z.infer<typeof EarningsDeltaMutationResponseSchema>;
