import {
  askResearchIc,
  contextualAskQuery,
  fetchMarketQuote,
  filingChangeRequest,
  planAskExecution,
  planBilingualQuery,
} from "@kanon/ai";
import { AgentAskRequestSchema, type AskTurn } from "@kanon/core";
import {
  getLatestFilingRedline,
  getSecSnapshotForUser,
  getSecurityByTicker,
  getThesisById,
  type KanonDb,
  listCachedSecFilingDocsByTicker,
  listResearchNotes,
  searchFilingChunksFts,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import {
  checkHostedAiQuota,
  isHostedAiConfigured,
  meterAiUsage,
  releaseHostedAiQuota,
  resolveEffectiveByok,
  validateByokBaseUrl,
} from "../../../_lib/byok-headers";
import { jsonError, jsonOk, readValidatedBody } from "../../../_lib/http";
import { parseMarketHeaders } from "../../../_lib/market-headers";
import { loadExternalSources } from "../../../_lib/mcp/connection-service";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ASK_IC_RATE_POLICY = { bucket: "ai_agent_ask", maxRequests: 25, windowMs: 60 * 1000 };

async function loadFilingChanges(tx: KanonDb, ticker: string, question: string) {
  const scope = filingChangeRequest(question);
  if (!scope || scope.unsupported) return null;
  const security = await getSecurityByTicker(tx, ticker);
  return security ? getLatestFilingRedline(tx, security.id, scope) : null;
}

async function loadAskContextInTx(tx: KanonDb, params: LoadParams) {
  const { question, history, sourceText, userId } = params;
  const thesis = await getThesisById(tx, params.thesisId, userId);
  if (!thesis) return null;
  const secSnapshot = await getSecSnapshotForUser(tx, thesis.ticker, userId);
  const policy = planAskExecution({ thesis, secSnapshot, question, sourceText, history });
  const paired = filingChangeRequest(question);
  const [cachedFilings, researchNotes, ftsRows, byok, redline] = await Promise.all([
    paired ? [] : listCachedSecFilingDocsByTicker(tx, thesis.ticker, 3),
    paired ? [] : listResearchNotes(tx, thesis.id, 12),
    paired ? [] : searchFilingChunksFts(tx, { ticker: thesis.ticker, tsQuery: params.tsQuery }),
    policy.local ? undefined : resolveEffectiveByok(tx, userId, params.request),
    loadFilingChanges(tx, thesis.ticker, question),
  ]);
  return {
    thesis,
    secSnapshot,
    cachedFilings,
    researchNotes,
    warehouseChunks: ftsRows,
    byok,
    redline,
    policy,
  };
}
interface LoadParams {
  thesisId: string;
  userId: string;
  request: Request;
  tsQuery: string;
  question: string;
  history?: AskTurn[];
  sourceText?: string;
  startedAt: number;
}
async function runAskAndMeter(params: {
  loaded: NonNullable<Awaited<ReturnType<typeof loadAskContextInTx>>>;
  userId: string;
  request: Request;
  question: string;
  history?: AskTurn[];
  sourceText?: string;
  abortSignal?: AbortSignal;
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
}) {
  const { loaded, question, history, sourceText, abortSignal } = params;
  const input = { ...loaded, question, history, sourceText, abortSignal };
  if (loaded.policy.local) return askResearchIc({ ...input, localOnly: true });
  let result: Awaited<ReturnType<typeof askResearchIc>>;
  try {
    const [externalSources, quote] = await Promise.all([
      loaded.byok || isHostedAiConfigured()
        ? loadExternalSources(params.withDb, params.userId)
        : undefined,
      loaded.policy.needsQuote
        ? fetchMarketQuote(loaded.thesis.ticker, {
            creds: parseMarketHeaders(params.request),
          }).catch(() => null)
        : null,
    ]);
    result = await askResearchIc({
      ...input,
      externalSources,
      marketQuote: quote?.ok ? quote.quote : null,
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

async function resolveAskLoaded(tx: KanonDb, params: LoadParams) {
  const ctx = await loadAskContextInTx(tx, params);
  if (!ctx) {
    return {
      ok: false as const,
      response: jsonError("未找到对应标的档案。", 404, params.startedAt, "NOT_FOUND"),
    };
  }
  if (ctx.policy.local) return { ok: true as const, ctx };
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
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, ASK_IC_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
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
      question: parsed.data.question,
      history: parsed.data.history,
      sourceText: parsed.data.sourceText,
      startedAt,
    });
  });
  if (!loaded.ok) return loaded.response;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]);
  const payload = await runAskAndMeter({
    loaded: loaded.ctx,
    request,
    userId: auth.user.id,
    question: parsed.data.question,
    history: parsed.data.history,
    sourceText: parsed.data.sourceText,
    abortSignal: signal,
    withDb: auth.withDb,
  });
  return jsonOk(payload, startedAt);
}
