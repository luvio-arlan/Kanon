import {
  buildAlignedDailyReturns,
  type CurrencyCode,
  computeLedgerPortfolioWeights,
  computeRebalancePreview,
  convertAlignedReturnsToBase,
  estimateShrunkCovariance,
  inferCurrencyFromTicker,
  normalizeCanonicalTicker,
  RebalancePreviewRequestSchema,
  RebalancePreviewResponseSchema,
  type ThesisDetail,
  todayIsoUtc,
} from "@kanon/core";
import {
  type KanonDb,
  LedgerPolicyError,
  listTheses,
  loadPortfolioAnalyticsContext,
  loadRebalanceMarketAndFxSupplement,
  type PortfolioAnalyticsContext,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readJsonBody } from "../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

type Input = Parameters<typeof computeRebalancePreview>[0];
type Context = Extract<PortfolioAnalyticsContext, { kind: "ready" }>;
function buildCurrencyMap(
  holdings: ReadonlyArray<{ ticker: string; tradeCurrency: CurrencyCode }>,
  trades: Input["trades"],
): Map<string, CurrencyCode> {
  const map = new Map<string, CurrencyCode>(holdings.map((h) => [h.ticker, h.tradeCurrency]));
  for (const t of trades) {
    if (map.has(t.ticker)) continue;
    const cur = t.tradeCurrency ?? inferCurrencyFromTicker(t.ticker);
    if (cur) map.set(t.ticker, cur);
  }
  return map;
}

function buildBaseCovariance(params: {
  aligned: ReturnType<typeof buildAlignedDailyReturns>;
  currencyByTicker: ReadonlyMap<string, CurrencyCode>;
  baseCurrency: CurrencyCode;
  barsByTicker: ReadonlyMap<string, Context["market"]["spyBars"]>;
  fxRatesByCurrency: Context["fxRatesByCurrency"];
}) {
  const alignedHoldings = params.aligned.includedTickers.flatMap((ticker) => {
    const tradeCurrency = params.currencyByTicker.get(ticker);
    return tradeCurrency ? [{ ticker, tradeCurrency }] : [];
  });
  if (alignedHoldings.length !== params.aligned.includedTickers.length) {
    return { covarianceTickers: [] as string[], covariance: null as number[][] | null };
  }
  const baseReturns = convertAlignedReturnsToBase({
    holdings: alignedHoldings,
    baseCurrency: params.baseCurrency,
    barsByTicker: params.barsByTicker,
    fxRatesByCurrency: params.fxRatesByCurrency,
    dates: params.aligned.dates,
    returnSeries: params.aligned.returnSeries,
  });
  if (!baseReturns) {
    return { covarianceTickers: [] as string[], covariance: null as number[][] | null };
  }
  return {
    covarianceTickers: params.aligned.includedTickers,
    covariance: estimateShrunkCovariance(baseReturns)?.covariance ?? null,
  };
}

async function ledgerPreview(
  tx: KanonDb,
  ctx: Context,
  trades: Input["trades"],
  sectors: Map<string, string>,
  from: string,
) {
  const weights = computeLedgerPortfolioWeights({ ...ctx, ...ctx.market, asOfDate: todayIsoUtc() });
  if (weights.fxMissingTickers.length)
    throw new LedgerPolicyError("FX_UNAVAILABLE", "缺少汇率，无法按基础币种估值持仓。", 409);
  const holdings = weights.holdings.map((h) => ({
    ...h,
    weightPct: weights.totalNav > 0 ? (100 * h.marketValue) / weights.totalNav : 0,
    sectorTag: sectors.get(h.ticker) ?? "未分类",
  }));
  const tickers = [...new Set([...holdings, ...trades].map((h) => h.ticker))];
  const currencyByTicker = buildCurrencyMap(holdings, trades);
  const { barsByTicker, dividendsByTicker, fxRatesByCurrency } =
    await loadRebalanceMarketAndFxSupplement(tx, {
      ctx,
      tickers,
      currencies: [ctx.baseCurrency, ...currencyByTicker.values()],
      fromDate: from,
    });
  const aligned = buildAlignedDailyReturns({ tickers, barsByTicker, dividendsByTicker });
  const covered = new Set(aligned.includedTickers);
  const equity = holdings.reduce((s, h) => s + h.marketValue, 0);
  const included = holdings
    .filter((h) => covered.has(h.ticker))
    .reduce((s, h) => s + h.marketValue, 0);
  const cov = buildBaseCovariance({
    aligned,
    currencyByTicker,
    baseCurrency: ctx.baseCurrency,
    barsByTicker,
    fxRatesByCurrency,
  });
  return computeRebalancePreview({
    ...weights,
    holdings,
    trades,
    accountId: ctx.accountId,
    baseCurrency: ctx.baseCurrency,
    basis: "ledger",
    cashWeightPct: weights.totalNav ? (100 * weights.cashBalance) / weights.totalNav : 0,
    ...cov,
    navCoveragePct: equity ? (100 * included) / equity : 0,
  });
}
function weightPreview(
  theses: ThesisDetail[],
  trades: Input["trades"],
  accountId: string | null,
  baseCurrency: CurrencyCode,
) {
  const holdings = theses
    .filter((t) => t.currentWeightPct > 0)
    .map((t) => {
      const tradeCurrency = inferCurrencyFromTicker(t.ticker);
      if (!tradeCurrency)
        throw new LedgerPolicyError("CURRENCY_UNCONFIRMED", `Unknown currency: ${t.ticker}`, 409);
      return {
        ticker: normalizeCanonicalTicker(t.ticker),
        tradeCurrency,
        weightPct: t.currentWeightPct,
        sectorTag: t.sectorTag,
      };
    });
  const cashWeightPct = holdings.length ? 100 - holdings.reduce((s, h) => s + h.weightPct, 0) : 0;
  return computeRebalancePreview({
    basis: holdings.length ? "thesis_weights" : "empty",
    holdings,
    trades,
    accountId,
    baseCurrency,
    totalNav: 0,
    cashBalance: 0,
    cashWeightPct,
    covariance: null,
    covarianceTickers: [],
    navCoveragePct: 0,
  });
}
async function preview(
  tx: KanonDb,
  userId: string,
  data: ReturnType<typeof RebalancePreviewRequestSchema.parse>,
) {
  const from = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const ctx = await loadPortfolioAnalyticsContext(tx, {
    userId,
    accountId: data.accountId ?? null,
    minHistoryFromDate: from,
  });
  if (ctx.kind === "currency_unconfirmed")
    throw new LedgerPolicyError("CURRENCY_UNCONFIRMED", "Confirm base currency", 409);
  if (ctx.kind === "no_account" && data.accountId)
    throw new LedgerPolicyError("ACCOUNT_NOT_FOUND", "Account not found", 404);
  const theses = await listTheses(tx, userId);
  const sectors = new Map(theses.map((t) => [normalizeCanonicalTicker(t.ticker), t.sectorTag]));
  const trades = data.trades.map((t) => ({
    ...t,
    sectorTag: t.sectorTag ?? sectors.get(t.ticker),
  }));
  if (ctx.kind === "ready" && ctx.transactions.length)
    return ledgerPreview(tx, ctx, trades, sectors, from);
  if (ctx.kind === "ready") return weightPreview(theses, trades, ctx.accountId, ctx.baseCurrency);
  const result = weightPreview(theses, trades, null, "USD");
  result.warnings.push("尚无账本净值，当前按研究权重预演（以 USD 计价）。");
  return result;
}
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrf = verifySameOrigin(request, startedAt);
  if (csrf) return csrf;
  const rate = await checkPersistentRateLimit(
    request,
    { bucket: "portfolio_rebalance", maxRequests: 60, windowMs: 60000 },
    startedAt,
  );
  if (rate) return rate;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(
    auth.user.id,
    { bucket: "portfolio_rebalance", maxRequests: 60, windowMs: 60000 },
    startedAt,
  );
  if (principalErr) return principalErr;
  const body = await readJsonBody(request, startedAt);
  if (!body.ok) return body.response;
  const parsed = RebalancePreviewRequestSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("Invalid rebalance legs", 400, startedAt, "INVALID_INPUT");
  try {
    const result = await auth.withDb((tx) => preview(tx, auth.user.id, parsed.data));
    return jsonOk(RebalancePreviewResponseSchema.parse(result), startedAt);
  } catch (err) {
    if (err instanceof LedgerPolicyError)
      return jsonError(err.message, err.status, startedAt, err.code);
    if (err instanceof RangeError) return jsonError(err.message, 400, startedAt, "INVALID_INPUT");
    throw err;
  }
}
