import { askResearchIc, contextualAskQuery, planBilingualQuery } from "@kanon/ai";
import { AgentAskRequestSchema, type AskTurn } from "@kanon/core";
import {
  getSecSnapshotForUser,
  getThesisById,
  type KanonDb,
  listCachedSecFilingDocsByTicker,
  listResearchNotes,
  searchFilingChunksFts,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import {
  checkHostedAiQuota,
  meterAiUsage,
  releaseHostedAiQuota,
  resolveEffectiveByok,
  validateByokBaseUrl,
} from "../../../_lib/byok-headers";
import { jsonError, jsonOk, readValidatedBody } from "../../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ASK_IC_RATE_POLICY = { bucket: "ai_agent_ask", maxRequests: 25, windowMs: 60 * 1000 };

async function loadAskContextInTx(
  tx: KanonDb,
  params: { thesisId: string; userId: string; request: Request; tsQuery: string },
) {
  const thesis = await getThesisById(tx, params.thesisId, params.userId);
  if (!thesis) return null;
  const [secSnapshot, cachedFilings, researchNotes, ftsRows, byok] = await Promise.all([
    getSecSnapshotForUser(tx, thesis.ticker, params.userId),
    listCachedSecFilingDocsByTicker(tx, thesis.ticker, 3),
    listResearchNotes(tx, thesis.id, 12),
    searchFilingChunksFts(tx, { ticker: thesis.ticker, tsQuery: params.tsQuery }),
    resolveEffectiveByok(tx, params.userId, params.request),
  ]);
  return { thesis, secSnapshot, cachedFilings, researchNotes, warehouseChunks: ftsRows, byok };
}

async function runAskAndMeter(params: {
  loaded: NonNullable<Awaited<ReturnType<typeof loadAskContextInTx>>>;
  userId: string;
  question: string;
  history?: AskTurn[];
  sourceText?: string;
  abortSignal?: AbortSignal;
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
}) {
  let result: Awaited<ReturnType<typeof askResearchIc>>;
  try {
    result = await askResearchIc({
      ...params.loaded,
      question: params.question,
      history: params.history,
      sourceText: params.sourceText,
      abortSignal: params.abortSignal,
    });
  } catch (err) {
    await releaseHostedAiQuota(params.withDb, params.userId, params.loaded.byok);
    throw err;
  }
  await meterAiUsage(params.withDb, {
    userId: params.userId,
    thesisId: params.loaded.thesis.id,
    route: "/api/ai/agent/ask",
    engine: result.engine,
    byok: params.loaded.byok,
    usage: result.usage,
  });
  return result;
}

async function resolveAskLoaded(
  tx: KanonDb,
  params: {
    thesisId: string;
    userId: string;
    request: Request;
    tsQuery: string;
    startedAt: number;
  },
) {
  const ctx = await loadAskContextInTx(tx, params);
  if (!ctx) {
    return {
      ok: false as const,
      response: jsonError("未找到对应标的档案。", 404, params.startedAt, "NOT_FOUND"),
    };
  }
  const baseUrlErr = validateByokBaseUrl(ctx.byok, params.startedAt);
  if (baseUrlErr) return { ok: false as const, response: baseUrlErr };
  const quotaErr = await checkHostedAiQuota(tx, params.userId, ctx.byok, params.startedAt);
  if (quotaErr) return { ok: false as const, response: quotaErr };
  return { ok: true as const, ctx };
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const rateErr = await checkPersistentRateLimit(request, ASK_IC_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(auth.user.id, ASK_IC_RATE_POLICY, startedAt);
  if (principalErr) return principalErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    AgentAskRequestSchema,
    "质询参数不合法。",
  );
  if (!parsed.ok) return parsed.response;
  const plan = planBilingualQuery(contextualAskQuery(parsed.data.question, parsed.data.history));
  const loaded = await auth.withDb(async (tx) => {
    const guard = await requireThesisAccess(
      tx,
      parsed.data.thesisId,
      auth.user.id,
      "comment",
      startedAt,
    );
    if (!guard.ok) return { ok: false as const, response: guard.response };
    return resolveAskLoaded(tx, {
      thesisId: parsed.data.thesisId,
      userId: auth.user.id,
      request,
      tsQuery: plan.tsQuery,
      startedAt,
    });
  });
  if (!loaded.ok) return loaded.response;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  const payload = await runAskAndMeter({
    loaded: loaded.ctx,
    userId: auth.user.id,
    question: parsed.data.question,
    history: parsed.data.history,
    sourceText: parsed.data.sourceText,
    abortSignal: signal,
    withDb: auth.withDb,
  });
  return jsonOk(payload, startedAt);
}
