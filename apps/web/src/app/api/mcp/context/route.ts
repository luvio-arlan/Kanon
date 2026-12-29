import {
  analyzeSecForensics,
  analyzeSecQuality,
  calculateImpliedExpectations,
  calculatePortfolioAnalytics,
  calculateResearchReadiness,
  reportReviewScenarios,
  reportScenarioRow,
  reportScenarioValuation,
  reportThesisScenarios,
  TickerSymbolSchema,
} from "@kanon/core";
import {
  getLatestAgentRun,
  getSecSnapshotForUser,
  getThesisByTicker,
  type KanonDb,
  listInboundCrossChecks,
  listQuarterlyReviews,
  listTheses,
} from "@kanon/core/db";
import { requireMcpAuthContext } from "../../_lib/auth-session";
import { jsonError, jsonOk } from "../../_lib/http";
import { checkPersistentRateLimit, checkPrincipalRateLimit } from "../../_lib/request-guards";
import { type LiveQuotes, loadLiveQuotes, priceTheses, priceThesis } from "../_mcp-pricing";

export const dynamic = "force-dynamic";

const MCP_CONTEXT_RATE_POLICY = { bucket: "mcp_context", maxRequests: 60, windowMs: 60 * 1000 };

async function buildSingleTickerContext(
  db: KanonDb,
  thesis: Awaited<ReturnType<typeof listTheses>>[number],
  userId: string,
  quotes: LiveQuotes,
) {
  const [secSnapshot, reviews, latestAgentRun, inboundCrossChecks] = await Promise.all([
    getSecSnapshotForUser(db, thesis.ticker, userId),
    listQuarterlyReviews(db, thesis.id),
    getLatestAgentRun(db, thesis.id),
    listInboundCrossChecks(db, thesis.id, userId),
  ]);
  const secQuality = analyzeSecQuality(secSnapshot?.annuals ?? []);
  const secForensics = analyzeSecForensics(
    secSnapshot?.annuals ?? [],
    secSnapshot?.quarterlies ?? [],
  );
  const live = priceThesis(thesis, quotes);
  return {
    schemaVersion: "kanon-mcp-context/v1",
    scope: "ticker" as const,
    thesis: reportThesisScenarios(thesis),
    price: live.price,
    liveValuation: reportScenarioValuation(live.valuation),
    readiness: calculateResearchReadiness(thesis),
    expectations: calculateImpliedExpectations({
      summary: live.valuation,
      trailingEps: secQuality?.latestEps,
    }),
    secQuality,
    secForensics,
    inboundCrossChecks,
    quarterlyReviews: reviews.map(reportReviewScenarios),
    latestAgentBriefing: latestAgentRun?.briefing ?? null,
  };
}

function buildPortfolioContextPayload(
  theses: Awaited<ReturnType<typeof listTheses>>,
  quotes: LiveQuotes,
) {
  const priced = priceTheses(theses, quotes);
  return {
    schemaVersion: "kanon-mcp-context/v1",
    scope: "portfolio" as const,
    analytics: calculatePortfolioAnalytics(priced.map((p) => p.thesis)),
    theses: priced.map(({ thesis: t, price }) => ({
      id: t.id,
      ticker: t.ticker,
      companyName: t.companyName,
      sectorTag: t.sectorTag,
      status: t.status,
      portfolioRole: t.portfolioRole,
      currentWeightPct: t.currentWeightPct,
      targetMaxWeightPct: t.targetMaxWeightPct,
      ...price,
      ...reportScenarioRow(t.valuation),
      readinessScorePct: calculateResearchReadiness(t).scorePct,
    })),
  };
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const rateErr = await checkPersistentRateLimit(request, MCP_CONTEXT_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const auth = await requireMcpAuthContext(request, startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(
    auth.user.id,
    MCP_CONTEXT_RATE_POLICY,
    startedAt,
  );
  if (principalErr) return principalErr;

  const rawTicker = new URL(request.url).searchParams.get("ticker");
  if (rawTicker !== null && rawTicker.trim() !== "") {
    const parsedTicker = TickerSymbolSchema.safeParse(rawTicker);
    if (!parsedTicker.success) {
      return jsonError("无效的股票代码参数。", 400, startedAt, "INVALID_TICKER");
    }
    const ticker = parsedTicker.data;
    const quotes = await loadLiveQuotes(auth.withDb, auth.user.id, ticker);
    const payload = await auth.withDb(async (tx) => {
      const match = await getThesisByTicker(tx, ticker, auth.user.id);
      return match ? buildSingleTickerContext(tx, match, auth.user.id, quotes) : null;
    });
    if (!payload) {
      return jsonError(`研究库中未找到代码为 ${ticker} 的标的。`, 404, startedAt, "NOT_FOUND");
    }
    return jsonOk(payload, startedAt);
  }
  const theses = await auth.withDb((tx) => listTheses(tx, auth.user.id));
  const activeTickers = theses.filter((t) => t.status === "active").map((t) => t.ticker);
  const quotes = await loadLiveQuotes(auth.withDb, auth.user.id, undefined, activeTickers);
  return jsonOk(buildPortfolioContextPayload(theses, quotes), startedAt);
}
