import { fetchMarketQuotes, type MarketAdapterCredentials } from "@kanon/ai";
import { type MarketQuoteSnapshot, resolveUsableQuote } from "@kanon/core";
import {
  buildMarketQuoteCacheKey,
  getCachedMarketQuotes,
  type KanonDb,
  upsertCachedMarketQuotes,
} from "@kanon/core/db";

function mergeQuoteLookup(params: {
  tickers: readonly string[];
  cachedMap: ReadonlyMap<string, MarketQuoteSnapshot>;
  freshMap: Awaited<ReturnType<typeof fetchMarketQuotes>>;
  providerPref: string;
  shouldPersist: boolean;
}) {
  const quotes: Record<string, MarketQuoteSnapshot> = {};
  const missingTickers: string[] = [];
  const persistEntries: Array<{ cacheKey: string; quote: MarketQuoteSnapshot }> = [];

  for (const ticker of params.tickers) {
    const hit = resolveUsableQuote(ticker, params.cachedMap.get(ticker));
    if (hit) {
      quotes[ticker] = hit;
      continue;
    }
    const res = params.freshMap.get(ticker);
    if (!res?.ok) {
      missingTickers.push(ticker);
      continue;
    }
    quotes[ticker] = res.quote;
    if (params.shouldPersist) {
      persistEntries.push({
        cacheKey: buildMarketQuoteCacheKey(ticker, params.providerPref),
        quote: res.quote,
      });
    }
  }
  return { quotes, missingTickers, persistEntries };
}

export async function resolveLiveQuotes(params: {
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
  tickers: readonly string[];
  creds?: MarketAdapterCredentials;
  bypassCache: boolean;
}) {
  const providerPref = params.creds?.provider ?? "auto";
  const canUseDbCache = !params.bypassCache && !params.creds?.apiKey;
  const cachedMap = canUseDbCache
    ? await params.withDb((tx) =>
        getCachedMarketQuotes(
          tx,
          params.tickers.map((t) => buildMarketQuoteCacheKey(t, providerPref)),
        ),
      )
    : new Map<string, MarketQuoteSnapshot>();

  const toFetch = params.tickers.filter((t) => !resolveUsableQuote(t, cachedMap.get(t)));
  const freshMap =
    toFetch.length > 0
      ? await fetchMarketQuotes(toFetch, { creds: params.creds, bypassCache: params.bypassCache })
      : new Map();

  const { quotes, missingTickers, persistEntries } = mergeQuoteLookup({
    tickers: params.tickers,
    cachedMap,
    freshMap,
    providerPref,
    shouldPersist: !params.creds?.apiKey,
  });
  if (persistEntries.length > 0) {
    await params.withDb((tx) => upsertCachedMarketQuotes(tx, persistEntries));
  }
  return { quotes, missingTickers };
}
