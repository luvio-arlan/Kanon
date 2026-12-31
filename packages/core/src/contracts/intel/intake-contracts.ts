import { z } from "zod";
import type {
  GuidanceBasis,
  GuidanceFiscalPeriod,
  GuidanceInput,
  GuidanceMetric,
  GuidanceUnit,
} from "./guidance-contracts";

export const INTAKE_LOCAL_ONLY_MARKER = "[LOCAL_ONLY_NO_OUTBOUND_LLM]";

export function hasLocalOnlyMarker(input: unknown): boolean {
  return Boolean(input && JSON.stringify(input)?.includes(INTAKE_LOCAL_ONLY_MARKER));
}

export const IntakeSourceKindSchema = z.enum(["hkex_pdf", "earnings_transcript", "filing_text"]);
export type IntakeSourceKind = z.infer<typeof IntakeSourceKindSchema>;

export const IntakeMetricSchema = z.enum([
  "revenue",
  "gross_profit",
  "gross_margin",
  "operating_income",
  "operating_margin",
  "net_income",
  "diluted_eps",
  "free_cash_flow",
  "capex",
  "cash",
  "total_debt",
  "guidance",
  "custom",
]);
export type IntakeMetric = z.infer<typeof IntakeMetricSchema>;

export const IntakeUnitSchema = z.enum(["currency", "pct", "per_share"]);
export type IntakeUnit = z.infer<typeof IntakeUnitSchema>;

export const IntakeBasisSchema = z.enum(["ifrs", "non_ifrs", "gaap", "non_gaap", "unspecified"]);
export type IntakeBasis = z.infer<typeof IntakeBasisSchema>;

export const IntakeExtractedStatusSchema = z.enum(["ready", "ambiguous", "rejected"]);
export type IntakeExtractedStatus = z.infer<typeof IntakeExtractedStatusSchema>;

export const IntakeCandidateStatusSchema = z.enum(["ready", "ambiguous", "rejected", "adopted"]);
export type IntakeCandidateStatus = z.infer<typeof IntakeCandidateStatusSchema>;

export const IntakeAdoptTargetSchema = z.enum([
  "research_note",
  "guidance_commitment",
  "manual_financial",
]);
export type IntakeAdoptTarget = z.infer<typeof IntakeAdoptTargetSchema>;

export const IntakeExtractedCandidateSchema = z.object({
  docVersion: z.string().trim().min(1).max(60),
  page: z.number().int().min(1),
  tableOrRow: z.string().trim().min(1).max(160),
  quote: z.string().trim().min(6).max(800),
  metric: IntakeMetricSchema,
  value: z.number().finite().nullable(),
  unit: IntakeUnitSchema,
  currency: z.string().trim().min(1).max(12),
  period: z.string().trim().min(1).max(40),
  basis: IntakeBasisSchema,
  status: IntakeExtractedStatusSchema,
  reason: z.string().trim().max(320).nullable(),
});
export type IntakeExtractedCandidate = z.infer<typeof IntakeExtractedCandidateSchema>;

export const IntakeCandidateSchema = IntakeExtractedCandidateSchema.extend({
  id: z.string().min(1),
  documentId: z.string().min(1),
  thesisId: z.string().min(1),
  status: IntakeCandidateStatusSchema,
  adoptedTarget: IntakeAdoptTargetSchema.nullable(),
  adoptedRefId: z.string().nullable(),
  adoptedAt: z.string().nullable(),
});
export type IntakeCandidate = z.infer<typeof IntakeCandidateSchema>;

export const IntakeDocumentSchema = z.object({
  id: z.string().min(1),
  thesisId: z.string().min(1),
  title: z.string().trim().min(1).max(160),
  sourceKind: IntakeSourceKindSchema,
  docVersion: z.string().trim().min(1).max(60),
  authorized: z.boolean(),
  llmOutboundAllowed: z.boolean(),
  pageCount: z.number().int().min(1),
  excerpt: z.string(),
  createdAt: z.string().min(1),
});
export type IntakeDocument = z.infer<typeof IntakeDocumentSchema>;

const IntakeExtractOpSchema = z
  .object({
    op: z.literal("extract"),
    title: z.string().trim().min(1).max(160),
    sourceKind: IntakeSourceKindSchema,
    docVersion: z.string().trim().min(1).max(60).default("v1"),
    authorized: z.boolean(),
    allowOutboundLlm: z.boolean().default(false),
    text: z.string().max(120_000).optional(),
    pdfBase64: z.string().max(4_000_000).optional(),
  })
  .refine(
    (v) =>
      (typeof v.text === "string" && v.text.trim().length > 0) ||
      (typeof v.pdfBase64 === "string" && v.pdfBase64.trim().length > 0),
    {
      path: ["text"],
      message: "请提供文本内容或数字原生 PDF 文档。",
    },
  );

export const IntakePostRequestSchema = z.discriminatedUnion("op", [
  IntakeExtractOpSchema,
  z.object({
    op: z.literal("adopt"),
    candidateId: z.string().min(1),
    target: IntakeAdoptTargetSchema,
  }),
  z.object({
    op: z.literal("reject"),
    candidateId: z.string().min(1),
    reason: z.string().trim().max(240).optional(),
  }),
]);
export type IntakePostRequest = z.infer<typeof IntakePostRequestSchema>;

export const IntakeListResponseSchema = z.object({
  documents: z.array(IntakeDocumentSchema),
  candidates: z.array(IntakeCandidateSchema),
  createdDocumentId: z.string().min(1).optional(),
  adoptedRefId: z.string().min(1).optional(),
  notice: z.string().optional(),
});
export type IntakeListResponse = z.infer<typeof IntakeListResponseSchema>;

export class IntakePolicyError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "IntakePolicyError";
    this.code = code;
    this.status = status;
  }
}

const GUIDANCE_METRIC_MAP: Readonly<Partial<Record<IntakeMetric, GuidanceMetric>>> = {
  revenue: "revenue",
  gross_margin: "gross_margin",
  operating_margin: "operating_margin",
  diluted_eps: "diluted_eps",
  free_cash_flow: "free_cash_flow",
  capex: "capex",
};

function mapGuidanceBasis(basis: IntakeCandidate["basis"]): GuidanceBasis {
  if (basis === "gaap" || basis === "ifrs") return "gaap";
  return basis === "non_gaap" || basis === "non_ifrs" ? "non_gaap" : "unspecified";
}

function mapGuidanceUnit(metric: GuidanceMetric, unit: IntakeCandidate["unit"]): GuidanceUnit {
  if (metric === "gross_margin" || metric === "operating_margin") return "pct";
  if (metric === "diluted_eps") return "usd_per_share";
  return unit === "pct" ? "pct" : unit === "per_share" ? "usd_per_share" : "usd";
}

export function invalidIntake(code: string, message: string): never {
  throw new IntakePolicyError(code, message, 422);
}

function guidancePeriod(period: string) {
  const normalized = period
    .toUpperCase()
    .replace(/^(?:Q([1-4])|([1-4])Q)\s*((?:FY)?\d{4})$/, "$3 Q$1$2");
  const match = /^(?:FY)?((?:19|20)\d{2})(?:\s*(Q[1-4]))?$/.exec(normalized);
  if (!match)
    invalidIntake(
      "UNSUPPORTED_GUIDANCE_PERIOD",
      "指引账本仅支持完整财年或单季度期间，半年度指标请采纳至研究纪要。",
    );
  return { fiscalYear: Number(match[1]), fiscalPeriod: (match[2] ?? "FY") as GuidanceFiscalPeriod };
}

export function intakeGuidanceInput(
  cand: Omit<IntakeCandidate, "adoptedAt">,
  doc: { id: string; createdAt: Date },
  prefix: string,
): GuidanceInput {
  if (cand.value === null) invalidIntake("INVALID_GUIDANCE_CANDIDATE", "指引指标需要明确数值。");
  if (cand.unit !== "pct" && cand.currency.trim().toUpperCase() !== "USD")
    invalidIntake(
      "CURRENCY_MISMATCH",
      "当前指引账本仅支持美元金额或百分比口径，非美元货币指标请采纳至研究纪要。",
    );
  const metric = GUIDANCE_METRIC_MAP[cand.metric] ?? "custom";
  const { fiscalYear, fiscalPeriod } = guidancePeriod(cand.period);
  const trimmed = cand.quote.trim();
  const quote =
    trimmed.length >= 12
      ? trimmed.slice(0, 600)
      : `[P.${cand.page} ${cand.tableOrRow}] ${trimmed}`.slice(0, 600);
  return {
    metric,
    customLabel: metric === "custom" ? cand.tableOrRow.slice(0, 60) : undefined,
    basis: mapGuidanceBasis(cand.basis),
    unit: mapGuidanceUnit(metric, cand.unit),
    targetFiscalYear: fiscalYear,
    targetFiscalPeriod: fiscalPeriod,
    issuedOn: doc.createdAt.toISOString().slice(0, 10),
    low: cand.value,
    high: cand.value,
    source: {
      kind: "manual",
      url: `https://app.kanon.hk/intake/${encodeURIComponent(doc.id)}#p${cand.page}`,
      quote: (prefix + quote).slice(0, 600),
    },
  };
}
export function intakeFinancialYear(
  cand: Pick<IntakeCandidate, "period" | "basis" | "metric" | "unit">,
) {
  if (!/^(?:FY)?(?:19|20)\d{2}$/i.test(cand.period))
    invalidIntake(
      "INVALID_FINANCIAL_PERIOD",
      "仅完整年度指标可写入年度财报快照，季度或半年度数据请采纳至研究纪要或管理层指引。",
    );
  if (cand.basis === "non_gaap" || cand.basis === "non_ifrs")
    invalidIntake(
      "INVALID_FINANCIAL_BASIS",
      "非准则调整口径不可直接覆盖法定年度财报，请采纳至研究纪要或管理层指引。",
    );
  const unit =
    cand.metric === "gross_margin"
      ? "pct"
      : cand.metric === "diluted_eps"
        ? "per_share"
        : "currency";
  if (cand.unit !== unit) invalidIntake("INVALID_FINANCIAL_UNIT", "指标与数值单位不匹配。");
  return `FY${cand.period.slice(-4)}`;
}
