import { CopilotRequestSchema, runThesisCopilot } from "@kanon/ai";
import { getSecSnapshotForUser, getThesisById, upsertCopilotOutput } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import {
  checkHostedAiQuota,
  meterAiUsage,
  releaseHostedAiQuota,
  resolveEffectiveByok,
  validateByokBaseUrl,
} from "../../_lib/byok-headers";
import { jsonError, jsonOk, readValidatedBody } from "../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";
import { requireThesisAccess } from "../../_lib/thesis-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COPILOT_RATE_POLICY = { bucket: "ai_copilot", maxRequests: 20, windowMs: 60 * 1000 };

async function executeAndSaveCopilot(params: {
  withDb: <T>(fn: (tx: import("@kanon/core/db").KanonDb) => Promise<T>) => Promise<T>;
  userId: string;
  action: "earnings_digest" | "red_team" | "investment_memo";
  sourceText?: string;
  abortSignal?: AbortSignal;
  thesis: NonNullable<Awaited<ReturnType<typeof getThesisById>>>;
  secSnapshot: Awaited<ReturnType<typeof getSecSnapshotForUser>>;
  byok: Awaited<ReturnType<typeof resolveEffectiveByok>>;
}) {
  let result: Awaited<ReturnType<typeof runThesisCopilot>>;
  try {
    result = await runThesisCopilot({
      action: params.action,
      thesis: params.thesis,
      secSnapshot: params.secSnapshot,
      sourceText: params.sourceText,
      byok: params.byok,
      abortSignal: params.abortSignal,
    });
  } catch (err) {
    await releaseHostedAiQuota(params.withDb, params.userId, params.byok);
    throw err;
  }
  await meterAiUsage(params.withDb, {
    userId: params.userId,
    thesisId: params.thesis.id,
    route: "/api/ai/copilot",
    engine: result.engine,
    byok: params.byok,
    usage: result.usage,
  });
  if (params.abortSignal?.aborted) return result;
  await params.withDb(async (tx) => {
    await upsertCopilotOutput(tx, params.thesis.id, {
      action: result.action,
      engine: result.engine,
      payload: result.data,
    });
  });
  return result;
}

async function loadCopilotInputsInTx(
  tx: import("@kanon/core/db").KanonDb,
  thesisId: string,
  userId: string,
  request: Request,
) {
  const thesis = await getThesisById(tx, thesisId, userId);
  if (!thesis) return null;
  const [secSnapshot, byok] = await Promise.all([
    getSecSnapshotForUser(tx, thesis.ticker, userId),
    resolveEffectiveByok(tx, userId, request),
  ]);
  return { thesis, secSnapshot, byok };
}

async function loadCopilotQuotaAndInputs(
  tx: import("@kanon/core/db").KanonDb,
  thesisId: string,
  userId: string,
  request: Request,
  startedAt: number,
) {
  const ctx = await loadCopilotInputsInTx(tx, thesisId, userId, request);
  if (!ctx) {
    return {
      ok: false as const,
      response: jsonError("未找到对应标的档案。", 404, startedAt, "NOT_FOUND"),
    };
  }
  const baseUrlErr = validateByokBaseUrl(ctx.byok, startedAt);
  if (baseUrlErr) return { ok: false as const, response: baseUrlErr };
  const quotaErr = await checkHostedAiQuota(tx, userId, ctx.byok, startedAt);
  if (quotaErr) return { ok: false as const, response: quotaErr };
  return { ok: true as const, ...ctx };
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, COPILOT_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, COPILOT_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    CopilotRequestSchema,
    "投研副驾驶参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const loaded = await auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(
      tx,
      parsed.data.thesisId,
      auth.user.id,
      "write",
      startedAt,
    );
    if (!guard.ok) return { ok: false as const, response: guard.response };
    return loadCopilotQuotaAndInputs(tx, parsed.data.thesisId, auth.user.id, request, startedAt);
  });
  if (!loaded.ok) return loaded.response;
  const result = await executeAndSaveCopilot({
    withDb: auth.withDb,
    userId: auth.user.id,
    action: parsed.data.action,
    sourceText: parsed.data.sourceText,
    abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    thesis: loaded.thesis,
    secSnapshot: loaded.secSnapshot,
    byok: loaded.byok,
  });
  return jsonOk(result, startedAt);
}
