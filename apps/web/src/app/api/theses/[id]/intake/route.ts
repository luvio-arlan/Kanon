import { extractVerifiableDocumentIntake, IntakeAuthorizationError } from "@kanon/ai";
import {
  IntakeListResponseSchema,
  type IntakePostRequest,
  IntakePostRequestSchema,
} from "@kanon/core";
import {
  adoptIntakeCandidate,
  getSecurityByTicker,
  getThesisById,
  IntakePolicyError,
  type KanonDb,
  listThesisIntake,
  rejectIntakeCandidate,
  saveIntakeExtraction,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";

const INTAKE_RATE_POLICY = { bucket: "thesis_intake", maxRequests: 30, windowMs: 60 * 1000 };
const MAX_INTAKE_BODY_BYTES = 4 * 1024 * 1024;

function handleIntakeError(err: unknown, startedAt: number): Response {
  if (err instanceof IntakePolicyError) {
    return jsonError(err.message, err.status, startedAt, err.code);
  }
  if (err instanceof IntakeAuthorizationError) {
    return jsonError(err.message, 403, startedAt, err.code);
  }
  throw err;
}

async function runExtractFlow(params: {
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
  thesisId: string;
  req: Extract<IntakePostRequest, { op: "extract" }>;
  startedAt: number;
}): Promise<Response> {
  const { req, startedAt } = params;
  if (!req.authorized && req.allowOutboundLlm) {
    return jsonError("未获授权文档禁止外发至外部模型。", 403, startedAt, "unauthorized_document");
  }
  const extracted = extractVerifiableDocumentIntake({
    title: req.title,
    sourceKind: req.sourceKind,
    docVersion: req.docVersion,
    authorized: req.authorized,
    allowOutboundLlm: req.allowOutboundLlm,
    text: req.text,
    pdfBase64: req.pdfBase64,
  });
  const payload = await params.withDb(async (tx) => {
    const saved = await saveIntakeExtraction(tx, {
      thesisId: params.thesisId,
      title: req.title,
      sourceKind: req.sourceKind,
      docVersion: req.docVersion,
      authorized: req.authorized,
      llmOutboundAllowed: req.authorized && req.allowOutboundLlm,
      pageCount: extracted.pageCount,
      excerpt: extracted.excerpt,
      candidates: extracted.candidates,
    });
    const list = await listThesisIntake(tx, params.thesisId);
    return IntakeListResponseSchema.parse({
      ...list,
      createdDocumentId: saved.document.id,
      ...(extracted.notice ? { notice: extracted.notice } : {}),
    });
  });
  return jsonOk(payload, startedAt, 201);
}

async function runAdoptOrRejectTx(
  tx: KanonDb,
  params: {
    thesisId: string;
    userId: string;
    req: Exclude<IntakePostRequest, { op: "extract" }>;
    startedAt: number;
  },
) {
  const { thesisId, userId, req, startedAt } = params;
  if (req.op === "adopt") {
    const thesis = await getThesisById(tx, thesisId, userId);
    if (!thesis) {
      return {
        ok: false as const,
        response: jsonError("研究标的不存在。", 404, startedAt, "NOT_FOUND"),
      };
    }
    const sec = await getSecurityByTicker(tx, thesis.ticker);
    const adopted = await adoptIntakeCandidate(tx, {
      thesisId,
      userId,
      ticker: thesis.ticker,
      companyName: thesis.companyName,
      securityId: sec?.id ?? null,
      candidateId: req.candidateId,
      target: req.target,
    });
    const list = await listThesisIntake(tx, thesisId);
    return {
      ok: true as const,
      data: IntakeListResponseSchema.parse({ ...list, adoptedRefId: adopted.adoptedRefId }),
    };
  }
  await rejectIntakeCandidate(tx, { thesisId, candidateId: req.candidateId, reason: req.reason });
  const list = await listThesisIntake(tx, thesisId);
  return { ok: true as const, data: IntakeListResponseSchema.parse(list) };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const { id: thesisId } = await context.params;
  const docParam = new URL(request.url).searchParams.get("documentId")?.trim() || undefined;
  const result = await auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "read", startedAt);
    if (!guard.ok) return { ok: false as const, response: guard.response };
    const data = await listThesisIntake(tx, thesisId, docParam);
    return { ok: true as const, data: IntakeListResponseSchema.parse(data) };
  });
  return result.ok ? jsonOk(result.data, startedAt) : result.response;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, INTAKE_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const userRateErr = await checkPrincipalRateLimit(
    auth.user.id,
    { bucket: "thesis_intake_user", maxRequests: 25, windowMs: 60 * 1000 },
    startedAt,
  );
  if (userRateErr) return userRateErr;
  const { id: thesisId } = await context.params;
  const body = await readJsonBody(request, startedAt, MAX_INTAKE_BODY_BYTES);
  if (!body.ok) return body.response;
  const parsed = IntakePostRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(
      formatZodError(parsed.error, "文档核验参数不合法。"),
      400,
      startedAt,
      "INVALID",
    );
  }
  const req = parsed.data;
  try {
    if (req.op === "extract") {
      const access = await auth.withDb(async (tx) => {
        const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "write", startedAt);
        return guard.ok ? { ok: true as const } : { ok: false as const, response: guard.response };
      });
      if (!access.ok) return access.response;
      return await runExtractFlow({ withDb: auth.withDb, thesisId, req, startedAt });
    }
    const result = await auth.withDb(async (tx) => {
      const guard = await requireThesisAccess(tx, thesisId, auth.user.id, "write", startedAt);
      if (!guard.ok) return { ok: false as const, response: guard.response };
      return runAdoptOrRejectTx(tx, { thesisId, userId: auth.user.id, req, startedAt });
    });
    return result.ok ? jsonOk(result.data, startedAt) : result.response;
  } catch (err) {
    return handleIntakeError(err, startedAt);
  }
}
