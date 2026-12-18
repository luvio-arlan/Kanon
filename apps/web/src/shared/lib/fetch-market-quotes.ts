import { type MarketQuotesResponse, MarketQuotesResponseSchema } from "@kanon/core";
import { buildMarketHeaders } from "./client-provider-storage";
import { kanonFetch } from "./kanon-fetch";

export const QUOTE_CACHE_TTL_MS = 15_000;

interface CachedQuotes {
  data: MarketQuotesResponse;
  storedAt: number;
}

const responseCache = new Map<string, CachedQuotes>();

export function readFreshQuotes(
  tickerKey: string,
  now: number = Date.now(),
): MarketQuotesResponse | null {
  const hit = responseCache.get(tickerKey);
  if (!hit || now - hit.storedAt > QUOTE_CACHE_TTL_MS) return null;
  return hit.data;
}

export function rememberQuotes(
  tickerKey: string,
  data: MarketQuotesResponse,
  now: number = Date.now(),
): void {
  responseCache.set(tickerKey, { data, storedAt: now });
  for (const [ticker, quote] of Object.entries(data.quotes)) {
    responseCache.set(ticker, {
      data: { ...data, quotes: { [ticker]: quote }, missingTickers: [] },
      storedAt: now,
    });
  }
}

export async function fetchMarketQuotes(tickerKey: string, force: boolean, signal: AbortSignal) {
  const url = `/api/market/quotes?tickers=${encodeURIComponent(tickerKey)}${force ? "&refresh=1" : ""}`;
  const res = await kanonFetch(url, MarketQuotesResponseSchema, {
    headers: buildMarketHeaders(),
    fallbackError: "实时行情暂不可用",
    signal,
  });
  if (res.ok) rememberQuotes(tickerKey, res.data);
  return res;
}
