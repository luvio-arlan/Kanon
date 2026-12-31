import { searchFilingExcerpts } from "@kanon/ai";
import {
  type ApiTokenScope,
  analyzeSecForensics,
  analyzeSecQuality,
  calculateImpliedExpectations,
  calculatePortfolioAnalytics,
  calculateResearchReadiness,
  reportReviewScenarios,
  reportScenarioRow,
  reportScenarioValuation,
  reportThesisScenarios,
  resolveThesisCurrency,
  restrictedFinancials,
  summarizeScenarioTargets,
  type ThesisDetail,
  TickerSymbolSchema,
  valuationEps,
} from "@kanon/core";
import {
  buildServerThesisSnapshot,
  getLatestAgentRun,
  getSecSnapshotForUser,
  getThesisByTicker,
  type KanonDb,
  listCachedSecFilingDocsByTicker,
  listInboundCrossChecks,
  listQuarterlyReviews,
  listTheses,
} from "@kanon/core/db";
import { z } from "zod";
import { buildCalibrationPayload, loadCalibrationInputs } from "../portfolio/_calibration";
import { LOCAL_FINANCIAL_MESSAGE, shareableFacts } from "./_mcp-evidence";
import { type LiveQuotes, priceTheses, priceThesis } from "./_mcp-pricing";
import { handleDiffThesisVersions, handleReadDossierAsOf } from "./_mcp-v3-tools";
import { executeMcpWriteToolCall, isMcpWriteTool } from "./_mcp-write-tools";

export { MCP_TOOL_DEFINITIONS } from "./_mcp-read-schemas";

const SearchExcerptsArgsSchema = z.object({
  ticker: TickerSymbolSchema,
  query: z.string().trim().min(1).max(300),
  limit: z.number().int().min(1).max(8).default(4),
});

async function handleThesisDossier(
  db: KanonDb,
  userId: string,
  tickerRaw: string,
  quotes: LiveQuotes = {},
): Promise<{ isError?: boolean; payload: unknown }> {
  const ticker = tickerRaw.trim().toUpperCase();
  const match = await getThesisByTicker(db, ticker, userId);
  if (!match) return { isError: true, payload: { error: `未找到标的 ${ticker} 的研究档案。` } };

  const [secSnapshot, reviews, latestAgentRun, inboundCrossChecks, snapshot] = await Promise.all([
    getSecSnapshotForUser(db, match.ticker, userId),
    listQuarterlyReviews(db, match.id),
    getLatestAgentRun(db, match.id),
    listInboundCrossChecks(db, match.id, userId),
    buildServerThesisSnapshot(db, match.id),
  ]);
  const facts = shareableFacts(secSnapshot, latestAgentRun);
  const live = priceThesis(match, quotes);
  return {
    payload: {
      thesis: reportThesisScenarios(match),
      snapshotHash: snapshot?.snapshotHash ?? null,
      price: live.price,
      liveValuation: reportScenarioValuation(live.valuation),
      readiness: calculateResearchReadiness(match),
      expectations: calculateImpliedExpectations({
        summary: live.valuation,
        trailingEps: facts.secQuality ? valuationEps(match.ticker, secSnapshot).value : null,
      }),
      ...facts,
      inboundCrossChecks,
      quarterlyReviews: reviews.map(reportReviewScenarios),
    },
  };
}

async function handlePortfolioSummary(db: KanonDb, userId: string, quotes: LiveQuotes = {}) {
  const priced = priceTheses(await listTheses(db, userId), quotes);
  return {
    analytics: calculatePortfolioAnalytics(priced.map((p) => p.thesis)),
    theses: priced.map(({ thesis: t, price }) => ({
      id: t.id,
      ticker: t.ticker,
      companyName: t.companyName,
      sectorTag: t.sectorTag,
      status: t.status,
      portfolioRole: t.portfolioRole,
      currentWeightPct: t.currentWeightPct,
      ...price,
      ...reportScenarioRow(t.valuation),
      readinessScorePct: calculateResearchReadiness(t).scorePct,
      upcomingCatalystsCount: t.catalysts.filter((c) => c.status === "upcoming").length,
    })),
  };
}

async function handleCatalystsList(db: KanonDb, userId: string, args: Record<string, unknown>) {
  const tickerFilter = typeof args.ticker === "string" ? args.ticker.trim().toUpperCase() : "";
  const onlyHigh = args.onlyHighImpact === true;
  const theses = await listTheses(db, userId);
  const items = theses
    .filter((t) => t.status === "active" && (!tickerFilter || t.ticker === tickerFilter))
    .flatMap((t) =>
      t.catalysts
        .filter((c) => c.status === "upcoming" && (!onlyHigh || c.impact === "high"))
        .map((c) => ({
          ticker: t.ticker,
          companyName: t.companyName,
          ...c,
        })),
    );
  return { count: items.length, catalysts: items };
}

async function handleSecForensics(
  db: KanonDb,
  userId: string,
  tickerRaw: string,
): Promise<{ isError?: boolean; payload: unknown }> {
  const ticker = tickerRaw.trim().toUpperCase();
  const snap = await getSecSnapshotForUser(db, ticker, userId);
  if (restrictedFinancials(snap))
    return { isError: true, payload: { error: LOCAL_FINANCIAL_MESSAGE } };
  if (!snap) return { isError: true, payload: { error: `未找到 ${ticker} 的 SEC 财报缓存。` } };
  return {
    payload: {
      ticker: snap.ticker,
      entityName: snap.entityName,
      cik: snap.cik,
      fetchedAt: snap.fetchedAt,
      secQuality: analyzeSecQuality(snap.annuals),
      secForensics: analyzeSecForensics(snap.annuals, snap.quarterlies),
      recentFilings: snap.filings.slice(0, 6),
    },
  };
}

async function handleSearchFilingExcerpts(
  db: KanonDb,
  args: Record<string, unknown>,
): Promise<{ isError?: boolean; payload: unknown }> {
  const parsed = SearchExcerptsArgsSchema.safeParse(args);
  if (!parsed.success) {
    return {
      isError: true,
      payload: { error: "Invalid arguments: ticker, query (<=300 chars), limit (1-8)" },
    };
  }
  const docs = await listCachedSecFilingDocsByTicker(db, parsed.data.ticker);
  const matches = searchFilingExcerpts({
    query: parsed.data.query,
    filings: docs,
    limit: parsed.data.limit,
  });
  return {
    payload: {
      ticker: parsed.data.ticker,
      query: parsed.data.query,
      cachedDocsCount: docs.length,
      matches,
    },
  };
}

async function handlePortfolioCalibration(db: KanonDb, userId: string, quotes: LiveQuotes) {
  const { theses, reviews } = await loadCalibrationInputs(db, userId);
  return buildCalibrationPayload(theses, reviews, quotes);
}

export async function executeMcpToolCall(
  db: KanonDb,
  userId: string,
  name: string,
  args: Record<string, unknown>,
  scope: ApiTokenScope = "read",
  quotes: LiveQuotes = {},
): Promise<{ isError?: boolean; payload: unknown }> {
  if (isMcpWriteTool(name)) return executeMcpWriteToolCall(db, userId, name, args, scope);
  if (name === "read_dossier_as_of") return handleReadDossierAsOf(db, userId, args);
  if (name === "diff_thesis_versions") return handleDiffThesisVersions(db, userId, args);
  if (name === "list_portfolio_theses")
    return { payload: await handlePortfolioSummary(db, userId, quotes) };
  if (name === "get_portfolio_calibration") {
    return { payload: await handlePortfolioCalibration(db, userId, quotes) };
  }
  if (name === "list_upcoming_catalysts")
    return { payload: await handleCatalystsList(db, userId, args) };
  if (name === "search_sec_filing_excerpts") return handleSearchFilingExcerpts(db, args);
  const ticker = typeof args.ticker === "string" ? args.ticker : "";
  if (!ticker) return { isError: true, payload: { error: "Missing required argument: ticker" } };
  if (name === "get_thesis_dossier") return handleThesisDossier(db, userId, ticker, quotes);
  if (name === "get_sec_forensics") return handleSecForensics(db, userId, ticker);
  return { isError: true, payload: { error: `Unknown MCP tool: ${name}` } };
}

function describeThesisResource(thesis: ThesisDetail): string {
  const { baseTargetPrice } = summarizeScenarioTargets(thesis.valuation);
  const target =
    baseTargetPrice === null
      ? "scenarios not set"
      : `Base target ${resolveThesisCurrency({ ticker: thesis.ticker })} ${baseTargetPrice}`;
  return `${thesis.sectorTag} · ${target}`;
}

export async function listMcpResources(db: KanonDb, userId: string) {
  const theses = await listTheses(db, userId);
  return [
    {
      uri: "kanon://portfolio/summary",
      name: "KANON Portfolio Summary",
      description: "Active portfolio valuation matrix, weights, and concentration analytics",
      mimeType: "application/json",
    },
    ...theses.map((t) => ({
      uri: `kanon://thesis/${t.ticker}`,
      name: `${t.companyName} (${t.ticker}) Investment Dossier`,
      description: describeThesisResource(t),
      mimeType: "application/json",
    })),
  ];
}

export async function readMcpResource(
  db: KanonDb,
  userId: string,
  uri: string,
  quotes: LiveQuotes = {},
) {
  if (uri === "kanon://portfolio/summary") {
    const data = await handlePortfolioSummary(db, userId, quotes);
    return { uri, mimeType: "application/json", text: JSON.stringify(data, null, 2) };
  }
  const match = /^kanon:\/\/thesis\/([A-Za-z0-9.-]{1,10})$/.exec(uri);
  if (match?.[1]) {
    const res = await handleThesisDossier(db, userId, match[1], quotes);
    if (res.isError) return null;
    return { uri, mimeType: "application/json", text: JSON.stringify(res.payload, null, 2) };
  }
  return null;
}
