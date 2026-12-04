import type { RiskBreakdownBlock } from "../../contracts/analytics/risk-contracts";
import type { CurrencyCode } from "../../contracts/intel/primitives";
import { type DailyFxRatePoint, resolveCrossFxRateOnDate } from "../performance";
import type { CloseBarPoint } from "../performance/benchmark-tr";
import { roundTo } from "../valuation-scenarios";
import { type AlignedReturnsResult, buildAlignedDailyReturns } from "./aligned-returns";
import { CORRELATED_CLUSTER_CAP_PCT, clusterCorrelations } from "./correlation-clusters";
import { estimateShrunkCovariance } from "./covariance";
import { decomposePortfolioRisk } from "./risk-decomposition";

export const MIN_RISK_NAV_COVERAGE_PCT = 60;

type Holding = { ticker: string; weightPct: number; tradeCurrency: CurrencyCode };
type RiskInput = Omit<Parameters<typeof buildAlignedDailyReturns>[0], "tickers"> & {
  holdings: readonly Holding[];
  cashWeightPct: number;
  baseCurrency: CurrencyCode;
  fxRatesByCurrency: ReadonlyMap<string, readonly DailyFxRatePoint[]>;
};

export function unavailableRiskBlock(
  holdings: readonly Holding[],
  currency: CurrencyCode | null,
  unavailableReason: string,
  missingFxCurrencies: string[] = [],
): RiskBreakdownBlock {
  return {
    status: "unavailable",
    currency,
    unavailableReason,
    missingFxCurrencies,
    windowDays: 0,
    annualizedVolPct: null,
    portfolioBeta: null,
    diversificationRatio: null,
    effectiveNumHoldings: null,
    effectiveNumBets: null,
    shrinkageIntensity: null,
    clusters: [],
    contributions: holdings.map(({ ticker, weightPct }) => ({
      ticker,
      weightPct,
      standaloneVolPct: null,
      mcrPct: null,
      pcrPct: null,
      betaVsSpy: null,
    })),
  };
}

function riskBlock(
  holdings: Holding[],
  aligned: AlignedReturnsResult,
  currency: CurrencyCode | null,
): RiskBreakdownBlock {
  const cov = estimateShrunkCovariance(aligned.returnSeries);
  if (!cov) return unavailableRiskBlock(holdings, currency, "Insufficient return history");
  const tickers = aligned.includedTickers;
  const weightsPct = holdings.map((h) => h.weightPct);
  return {
    status: "ready",
    currency,
    unavailableReason: null,
    missingFxCurrencies: [],
    windowDays: aligned.dates.length,
    ...decomposePortfolioRisk({
      tickers,
      weights: weightsPct.map((w) => w / 100),
      covariance: cov.covariance,
      assetReturns: aligned.returnSeries,
      spyReturns: aligned.spyReturns,
    }),
    shrinkageIntensity: cov.shrinkageIntensity,
    clusters: clusterCorrelations({ tickers, weightsPct, correlation: cov.correlation }),
  };
}

function convertReturns(
  input: Pick<RiskInput, "baseCurrency" | "fxRatesByCurrency">,
  currency: CurrencyCode,
  bars: readonly CloseBarPoint[],
  dates: string[],
  returns: number[],
) {
  if (currency === input.baseCurrency) return returns;
  const sorted = [
    ...new Set(bars.filter((b) => Number.isFinite(b.close) && b.close > 0).map((b) => b.barDate)),
  ].sort();
  const previous = new Map(sorted.map((date, i) => [date, sorted[i - 1]]));
  const fx = (d: string) =>
    resolveCrossFxRateOnDate(currency, input.baseCurrency, d, input.fxRatesByCurrency);
  const converted: number[] = [];
  for (const [i, date] of dates.entries()) {
    const prev = previous.get(date);
    const start = prev && fx(prev);
    const end = fx(date);
    const local = returns[i];
    if (!start || !end || local === undefined) return null;
    converted.push((1 + local) * (end / start) - 1);
  }
  return converted;
}

function baseBlock(input: RiskInput, aligned: AlignedReturnsResult, included: Holding[]) {
  const missing = new Set<CurrencyCode>();
  const returnSeries: number[][] = [];
  for (const [i, holding] of included.entries()) {
    const series = convertReturns(
      input,
      holding.tradeCurrency,
      input.barsByTicker.get(holding.ticker) ?? [],
      aligned.dates,
      aligned.returnSeries[i] ?? [],
    );
    if (series) returnSeries.push(series);
    else missing.add(holding.tradeCurrency);
  }
  if (missing.size)
    return unavailableRiskBlock(
      input.holdings,
      input.baseCurrency,
      `Missing FX history: ${[...missing].join(", ")}`,
      [...missing],
    );
  const spyReturns =
    aligned.spyReturns &&
    convertReturns(input, "USD", input.spyBars ?? [], aligned.dates, aligned.spyReturns);
  return riskBlock(included, { ...aligned, returnSeries, spyReturns }, input.baseCurrency);
}

function weightSum(holdings: readonly Holding[]) {
  return holdings.reduce((sum, h) => sum + h.weightPct, 0);
}

/** Converts aligned daily local returns into `baseCurrency`; returns null if any holding lacks FX history. */
export function convertAlignedReturnsToBase(params: {
  holdings: ReadonlyArray<{ ticker: string; tradeCurrency: CurrencyCode }>;
  baseCurrency: CurrencyCode;
  barsByTicker: ReadonlyMap<string, readonly CloseBarPoint[]>;
  fxRatesByCurrency: ReadonlyMap<string, readonly DailyFxRatePoint[]>;
  dates: string[];
  returnSeries: number[][];
}): number[][] | null {
  const converted: number[][] = [];
  for (const [i, holding] of params.holdings.entries()) {
    const series = convertReturns(
      { baseCurrency: params.baseCurrency, fxRatesByCurrency: params.fxRatesByCurrency },
      holding.tradeCurrency,
      params.barsByTicker.get(holding.ticker) ?? [],
      params.dates,
      params.returnSeries[i] ?? [],
    );
    if (!series) return null;
    converted.push(series);
  }
  return converted;
}

function resolveAggregateStatus(available: boolean, insufficient: boolean, ready: boolean) {
  if (ready) return "ready" as const;
  return !available && !insufficient
    ? ("insufficient_coverage" as const)
    : ("insufficient_history" as const);
}

export function computeMultiCurrencyRiskSplit(input: RiskInput) {
  const { minDays = 60, maxDays = 252 } = input;
  const holdings = input.holdings.map((h) => ({ ...h, ticker: h.ticker.trim().toUpperCase() }));
  const aligned = buildAlignedDailyReturns({
    ...input,
    tickers: holdings.map((h) => h.ticker),
    minDays,
    maxDays,
  });
  const holdingByTicker = new Map(holdings.map((h) => [h.ticker, h]));
  const included = aligned.includedTickers
    .map((ticker) => holdingByTicker.get(ticker))
    .filter((h): h is Holding => Boolean(h));
  const total = weightSum(holdings);
  const navCoveragePct = total <= 1e-6 ? 0 : roundTo((weightSum(included) / total) * 100, 2);
  const insufficient = !included.length || aligned.dates.length < Math.max(minDays, 2);
  const reason = insufficient
    ? "Insufficient aligned price history"
    : `Covered equity weight ${navCoveragePct}% is below ${MIN_RISK_NAV_COVERAGE_PCT}%`;
  const available = !insufficient && navCoveragePct >= MIN_RISK_NAV_COVERAGE_PCT;
  const localSecurityRisk = available
    ? riskBlock(included, aligned, null)
    : unavailableRiskBlock(holdings, null, reason);
  const baseCurrencyRisk = available
    ? baseBlock(input, aligned, included)
    : unavailableRiskBlock(holdings, input.baseCurrency, reason);
  const primary = baseCurrencyRisk.status === "ready" ? baseCurrencyRisk : localSecurityRisk;
  const ready =
    available && (localSecurityRisk.status === "ready" || baseCurrencyRisk.status === "ready");
  return {
    ...primary,
    status: resolveAggregateStatus(available, insufficient, ready),
    basis: ready ? ("ledger_daily_cov" as const) : ("insufficient_history" as const),
    baseCurrency: input.baseCurrency,
    cashWeightPct: input.cashWeightPct,
    navCoveragePct,
    localSecurityRisk,
    baseCurrencyRisk,
    clusterCapPct: CORRELATED_CLUSTER_CAP_PCT,
    missingTickers: aligned.missingTickers,
  };
}
