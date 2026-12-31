import {
  type ByokCredentials,
  buildMarketBenchmarks,
  fetchMarketQuote,
  planBilingualQuery,
} from "@kanon/ai";
import {
  computeGuidanceCredibility,
  hasLocalOnlyMarker,
  restrictedFinancials,
  type SecSnapshot,
  type ThesisDetail,
} from "@kanon/core";
import {
  detectFactRestatements,
  getLatestAgentRun,
  getLatestFilingRedline,
  getLatestSegmentReport,
  getSecSnapshotForUser,
  getSecurityByTicker,
  type KanonDb,
  listCachedSecFilingDocsByTicker,
  listForecasts,
  listGuidanceCommitments,
  listPitFactHistory,
  listQuarterlyReviews,
  listResearchNotes,
  listThesisRevisions,
  searchFilingChunksFts,
} from "@kanon/core/db";
import { parseMarketHeaders } from "../market-headers";

export type WithDbFn = <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;

export interface AgentStreamParams {
  withDb: WithDbFn;
  thesis: ThesisDetail;
  secSnapshot?: SecSnapshot | null;
  userId: string;
  request: Request;
  sourceText?: string;
  byok: ByokCredentials | undefined;
}

export type EvidenceParams = Pick<
  AgentStreamParams,
  "withDb" | "thesis" | "userId" | "secSnapshot"
> & {
  request?: Request;
};

async function loadSecurityIntel(tx: KanonDb, ticker: string) {
  const security = await getSecurityByTicker(tx, ticker);
  if (!security)
    return { latestRedline: null, latestSegmentReport: null, pitRestatements: [], pitFactCount: 0 };
  const securityId = security.id;
  const [latestRedline, latestSegmentReport, history, changes] = await Promise.all([
    getLatestFilingRedline(tx, securityId),
    getLatestSegmentReport(tx, securityId),
    listPitFactHistory(tx, { securityId, concept: "revenue", duration: "annual" }),
    Promise.all(
      ["revenue", "net_income", "diluted_eps"].map((concept) =>
        detectFactRestatements(tx, { securityId, concept }),
      ),
    ),
  ]);
  return {
    latestRedline,
    latestSegmentReport,
    pitFactCount: history.length,
    pitRestatements: changes.flat().filter((r) => r.kind === "restatement"),
  };
}

async function loadExtendedEvidence(tx: KanonDb, { thesis, userId }: EvidenceParams) {
  const { tsQuery } = planBilingualQuery(
    [
      thesis.convictionSummary,
      thesis.businessFilter.keyDebate,
      ...thesis.hypotheses.slice(0, 3).map((h) => `${h.title} ${h.metricLabel}`),
    ].join(" "),
  );
  const [intel, rows, ftsChunks] = await Promise.all([
    loadSecurityIntel(tx, thesis.ticker),
    listForecasts(tx, userId, thesis.id),
    tsQuery.trim() ? searchFilingChunksFts(tx, { ticker: thesis.ticker, tsQuery, limit: 12 }) : [],
  ]);
  const forecasts = rows.map((r) => ({
    question: r.question,
    probabilities: r.probabilitiesJson,
    resolveBy: r.resolveBy,
    resolvedOutcomeIndex: r.outcomeJson?.outcomeIndex ?? null,
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
  }));
  return { ...intel, forecasts, ftsChunks };
}

function buildAgentSearchFts(
  params: EvidenceParams,
  fallbackChunks: Awaited<ReturnType<typeof loadExtendedEvidence>>["ftsChunks"],
) {
  return async (query: string) => {
    const plan = planBilingualQuery(query);
    if (!plan.tsQuery.trim()) return fallbackChunks;
    const rows = await params.withDb((tx) =>
      searchFilingChunksFts(tx, {
        ticker: params.thesis.ticker,
        tsQuery: plan.tsQuery,
        limit: 20,
      }),
    );
    return rows.length > 0 ? rows : fallbackChunks;
  };
}

function loadAgentBenchmarks(
  params: EvidenceParams,
  marketQuote: Extract<Awaited<ReturnType<typeof fetchMarketQuote>>, { ok: true }>["quote"] | null,
  secSnapshot: Awaited<ReturnType<typeof getSecSnapshotForUser>>,
  marketCreds: ReturnType<typeof parseMarketHeaders>,
) {
  return buildMarketBenchmarks({
    ticker: params.thesis.ticker,
    currentPrice: marketQuote?.effectivePrice ?? params.thesis.currentPrice,
    secSnapshot,
    loadCachedPeers: async (peerTickers) => {
      const snaps = await params.withDb((tx) =>
        Promise.all(peerTickers.map((pt) => getSecSnapshotForUser(tx, pt, params.userId))),
      );
      const map = new Map<string, NonNullable<(typeof snaps)[number]>>();
      for (const s of snaps) if (s && !restrictedFinancials(s)) map.set(s.ticker.toUpperCase(), s);
      return map;
    },
    creds: marketCreds,
  }).catch(() => null);
}

function loadResearchHistory(params: EvidenceParams) {
  return params.withDb(async (tx) => {
    const [
      secSnapshot,
      reviews,
      revisions,
      cachedFilings,
      researchNotes,
      guidanceItems,
      extended,
      priorRun,
    ] = await Promise.all([
      params.secSnapshot === undefined
        ? getSecSnapshotForUser(tx, params.thesis.ticker, params.userId)
        : params.secSnapshot,
      listQuarterlyReviews(tx, params.thesis.id),
      listThesisRevisions(tx, params.thesis.id),
      listCachedSecFilingDocsByTicker(tx, params.thesis.ticker, 3),
      listResearchNotes(tx, params.thesis.id, 12),
      listGuidanceCommitments(tx, params.thesis.id),
      loadExtendedEvidence(tx, params),
      getLatestAgentRun(tx, params.thesis.id),
    ]);
    return {
      ...extended,
      priorRun,
      secSnapshot,
      reviews,
      revisions,
      cachedFilings,
      researchNotes,
      guidanceCredibility: computeGuidanceCredibility(
        guidanceItems.filter((item) => !hasLocalOnlyMarker(item)),
      ),
    };
  });
}

export async function loadAgentEvidence(params: EvidenceParams) {
  const marketCreds = params.request ? parseMarketHeaders(params.request) : undefined;
  const [dbBundle, quoteRes] = await Promise.all([
    loadResearchHistory(params),
    fetchMarketQuote(params.thesis.ticker, { creds: marketCreds }).catch(() => null),
  ]);
  const marketQuote = quoteRes?.ok ? quoteRes.quote : null;
  const benchmarks = await loadAgentBenchmarks(
    params,
    marketQuote,
    dbBundle.secSnapshot,
    marketCreds,
  );
  return {
    ...dbBundle,
    marketQuote,
    benchmarks,
    searchFts: buildAgentSearchFts(params, dbBundle.ftsChunks),
  };
}
