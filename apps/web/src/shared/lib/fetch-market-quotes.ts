import { MarketQuotesResponseSchema } from "@kanon/core";
import { buildMarketHeaders } from "./client-provider-storage";
import { kanonFetch } from "./kanon-fetch";

export function fetchMarketQuotes(tickerKey: string, force: boolean, signal: AbortSignal) {
  const url = `/api/market/quotes?tickers=${encodeURIComponent(tickerKey)}${force ? "&refresh=1" : ""}`;
  return kanonFetch(url, MarketQuotesResponseSchema, {
    headers: buildMarketHeaders(),
    fallbackError: "实时行情暂不可用",
    signal,
  });
}
