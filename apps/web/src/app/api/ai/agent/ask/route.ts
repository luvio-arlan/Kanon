import {
  askResearchIc,
  hybridSearchChunks,
  planBilingualQuery,
  searchFilingExcerpts,
  verifyGroundedClaims,
} from "@kanon/ai";
import { AgentAskRequestSchema, analyzeSecForensics, type ThesisDetail } from "@kanon/core";
import {
  getSecSnapshotForUser,
  getThesisById,
  type KanonDb,
  listCachedSecFilingDocsByTicker,
  listResearchNotes,
  recordAiUsage,
  searchFilingChunksFts,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../../_lib/auth-session";
import {
  buildAiUsageEntry,
  checkHostedAiQuota,
  resolveEffectiveByok,
  validateByokBaseUrl,
} from "../../../_lib/byok-headers";
import { formatZodError, jsonError, jsonOk, readJsonBody } from "../../../_lib/http";
import { checkPersistentRateLimit, verifySameOrigin } from "../../../_lib/request-guards";
import { requireThesisAccess } from "../../../_lib/thesis-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ASK_IC_RATE_POLICY = { bucket: "ai_agent_ask", maxRequests: 25, windowMs: 60 * 1000 };

function verifyAskResult(
  thesis: ThesisDetail,
  answer: string,
  citations: readonly string[],
  evidenceTexts: ReadonlyMap<string, string>,
) {
  const chunkMap = new Map<string, string>();
  const claimCitations: string[] = [];
  for (let i = 0; i < citations.length; i += 1) {
    const cit = citations[i];
    if (!cit) continue;
    const key = `cit-${i}`;
    claimCitations.push(key);
    const verifiedText = evidenceTexts.get(cit);
    if (verifiedText !== undefined) chunkMap.set(key, verifiedText);
  }
  return verifyGroundedClaims({
    claims: [{ text: answer, citations: claimCitations }],
    knownConceptFacts: [
      { concept: "price", value: thesis.currentPrice, kind: "scalar" },
      { concept: "target_price", value: thesis.valuation.bear.targetPrice, kind: "scalar" },
      { concept: "target_price", value: thesis.valuation.base.targetPrice, kind: "scalar" },
      { concept: "target_price", value: thesis.valuation.bull.targetPrice, kind: "scalar" },
    ],
    chunkMap,
  });
}

function buildVerifiedAskEvidence(
  loaded: NonNullable<Awaited<ReturnType<typeof loadAskContextInTx>>>,
  topChunks: NonNullable<Awaited<ReturnType<typeof loadAskContextInTx>>>["warehouseChunks"],
  question: string,
  sourceText?: string,
) {
  const map = new Map<string, string>(
    topChunks.map((c) => [`${c.accession} · ${c.sectionCode} · ¶${c.paraIndex + 1}`, c.text]),
  );
  for (const hit of searchFilingExcerpts({
    query: `${question} ${loaded.thesis.ticker} ${loaded.thesis.businessFilter.keyDebate}`,
    filings: loaded.cachedFilings,
    researchNotes: loaded.researchNotes,
    sourceText,
    limit: 4,
  })) {
    map.set(hit.citation, hit.text);
  }
  const t = loaded.thesis;
  map.set(
    `${t.ticker} 三情景估值与 Reverse-DCF`,
    `${t.companyName} (${t.ticker}) 当前价 $${t.currentPrice} 悲观 $${t.valuation.bear.targetPrice} 中性 $${t.valuation.base.targetPrice} 乐观 $${t.valuation.bull.targetPrice}`,
  );
  const forensics = analyzeSecForensics(
    loaded.secSnapshot?.annuals ?? [],
    loaded.secSnapshot?.quarterlies ?? [],
  );
  if (forensics) {
    map.set(
      `SEC ${forensics.latestFiscalYear} 财务法证`,
      `SEC 法证评分 ${forensics.forensicScore}/100 ROIC ${forensics.roicPct ?? ""}% SBC/OCF ${forensics.sbcPctOfOcf ?? ""}%`,
    );
  }
  return map;
}

async function loadAskContextInTx(
  tx: KanonDb,
  params: { thesisId: string; userId: string; request: Request; tsQuery: string },
) {
  const thesis = await getThesisById(tx, params.thesisId, params.userId);
  if (!thesis) return null;
  const hasTerms = params.tsQuery.trim().length > 0;
  const [secSnapshot, cachedFilings, researchNotes, ftsRows, byok] = await Promise.all([
    getSecSnapshotForUser(tx, thesis.ticker, params.userId),
    listCachedSecFilingDocsByTicker(tx, thesis.ticker, 3),
    listResearchNotes(tx, thesis.id, 12),
    hasTerms
      ? searchFilingChunksFts(tx, {
          ticker: thesis.ticker,
          tsQuery: params.tsQuery,
          limit: 60,
        })
      : Promise.resolve([]),
    resolveEffectiveByok(tx, params.userId, params.request),
  ]);
  return {
    thesis,
    secSnapshot,
    cachedFilings,
    researchNotes,
    retrievalStatus: hasTerms ? ("fts" as const) : ("no_terms" as const),
    warehouseChunks: ftsRows.map((r) => ({
      id: r.id,
      accession: r.accession,
      sectionCode: r.sectionCode,
      paraIndex: r.paraIndex,
      text: r.text,
    })),
    byok,
  };
}

async function runAskAndMeter(params: {
  loaded: NonNullable<Awaited<ReturnType<typeof loadAskContextInTx>>>;
  userId: string;
  question: string;
  sourceText?: string;
  abortSignal?: AbortSignal;
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
}) {
  const reranked = hybridSearchChunks({
    query: params.question,
    chunks: params.loaded.warehouseChunks,
    topK: 6,
  });
  const topChunks = reranked.map((r) => r.chunk);
  const result = await askResearchIc({
    thesis: params.loaded.thesis,
    secSnapshot: params.loaded.secSnapshot,
    question: params.question,
    cachedFilings: params.loaded.cachedFilings,
    warehouseChunks: topChunks.length > 0 ? topChunks : params.loaded.warehouseChunks,
    researchNotes: params.loaded.researchNotes,
    sourceText: params.sourceText,
    byok: params.loaded.byok,
    abortSignal: params.abortSignal,
  });
  const groundingReport =
    result.engine === "vercel-ai-sdk"
      ? verifyAskResult(
          params.loaded.thesis,
          result.answer,
          result.citations,
          buildVerifiedAskEvidence(params.loaded, topChunks, params.question, params.sourceText),
        )
      : undefined;
  const usageEntry = await buildAiUsageEntry({
    userId: params.userId,
    thesisId: params.loaded.thesis.id,
    route: "/api/ai/agent/ask",
    engine: result.engine,
    byok: params.loaded.byok,
    usage: result.usage,
  });
  await params.withDb((tx) => recordAiUsage(tx, usageEntry)).catch(() => undefined);
  return groundingReport ? { ...result, groundingReport } : result;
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
  const quotaErr = await checkHostedAiQuota(auth.withDb, auth.user.id, request, startedAt);
  if (quotaErr) return quotaErr;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = AgentAskRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error, "质询参数不合法。"), 400, startedAt, "INVALID");
  }
  const plan = planBilingualQuery(parsed.data.question);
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
  const payload = await runAskAndMeter({
    loaded: loaded.ctx,
    userId: auth.user.id,
    question: parsed.data.question,
    sourceText: parsed.data.sourceText,
    abortSignal: request.signal,
    withDb: auth.withDb,
  });
  return jsonOk(payload, startedAt);
}
