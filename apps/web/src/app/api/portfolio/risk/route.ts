import {
  CORRELATED_CLUSTER_CAP_PCT,
  type CurrencyCode,
  computeLedgerPortfolioWeights,
  computeMultiCurrencyRiskSplit,
  PortfolioRiskResponseSchema,
  resolveClientAsOfDate,
  unavailableRiskBlock,
} from "@kanon/core";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonOk } from "../../_lib/http";
import { checkReadRateLimit } from "../../_lib/request-guards";
import { loadAnalyticsContextWithFx } from "../fx-coverage";

export const dynamic = "force-dynamic";

const RISK_HISTORY_CALENDAR_DAYS = 400;

function buildUnavailableRiskResponse(params: {
  accountId: string | null;
  cashWeightPct: number | null;
  baseCurrency: CurrencyCode | null;
  fxMissingTickers?: string[];
  status: "currency_unconfirmed" | "empty" | "insufficient_history";
  reason: string;
}) {
  const localSecurityRisk = unavailableRiskBlock([], null, params.reason);
  const baseCurrencyRisk = { ...localSecurityRisk, currency: params.baseCurrency };
  return PortfolioRiskResponseSchema.parse({
    ...localSecurityRisk,
    ...params,
    basis: params.status === "empty" ? "empty" : "insufficient_history",
    localSecurityRisk,
    baseCurrencyRisk,
    missingTickers: [],
    clusterCapPct: CORRELATED_CLUSTER_CAP_PCT,
  });
}

function riskHistoryFromDate(asOf: string): string {
  return new Date(Date.parse(`${asOf}T00:00:00Z`) - RISK_HISTORY_CALENDAR_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

type RiskContext = Awaited<ReturnType<typeof loadAnalyticsContextWithFx>>;

function emptyRisk(ctx: RiskContext) {
  return buildUnavailableRiskResponse({
    accountId: ctx.kind === "no_account" ? null : ctx.accountId,
    cashWeightPct: ctx.kind === "ready" ? 100 : null,
    baseCurrency: ctx.kind === "ready" ? ctx.baseCurrency : null,
    status: ctx.kind === "currency_unconfirmed" ? "currency_unconfirmed" : "empty",
    reason: ctx.kind === "currency_unconfirmed" ? "Account currency unconfirmed" : "No holdings",
  });
}

function buildRiskPayload(ctx: RiskContext, asOfDate: string) {
  if (ctx.kind !== "ready" || ctx.transactions.length === 0) return emptyRisk(ctx);
  const weights = computeLedgerPortfolioWeights({
    transactions: ctx.transactions,
    splitsByTicker: ctx.market.splitsByTicker,
    latestCloseByTicker: ctx.market.latestCloseByTicker,
    baseCurrency: ctx.baseCurrency,
    fxRatesByCurrency: ctx.fxRatesByCurrency,
    asOfDate,
  });
  if (weights.fxMissingTickers.length > 0 || weights.holdings.length === 0) {
    return buildUnavailableRiskResponse({
      accountId: ctx.accountId,
      cashWeightPct: weights.fxMissingTickers.length > 0 ? null : weights.cashWeightPct,
      baseCurrency: ctx.baseCurrency,
      status: weights.fxMissingTickers.length ? "insufficient_history" : "empty",
      reason: weights.fxMissingTickers.length ? "Missing FX rates for NAV weights" : "No holdings",
      fxMissingTickers: weights.fxMissingTickers,
    });
  }
  const risk = computeMultiCurrencyRiskSplit({
    ...ctx.market,
    holdings: weights.holdings,
    cashWeightPct: weights.cashWeightPct,
    baseCurrency: ctx.baseCurrency,
    fxRatesByCurrency: ctx.fxRatesByCurrency,
  });
  return PortfolioRiskResponseSchema.parse({ ...risk, accountId: ctx.accountId });
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkReadRateLimit(auth.user.id, "portfolio_risk", startedAt);
  if (rateErr) return rateErr;
  const accountId = new URL(request.url).searchParams.get("accountId")?.trim() || null;
  const asOfDate = resolveClientAsOfDate(new URL(request.url).searchParams.get("asOf"));
  const ctx = await loadAnalyticsContextWithFx(
    auth.withDb,
    { userId: auth.user.id, accountId, minHistoryFromDate: riskHistoryFromDate(asOfDate) },
    "/api/portfolio/risk",
  );
  return jsonOk(buildRiskPayload(ctx, asOfDate), startedAt);
}
