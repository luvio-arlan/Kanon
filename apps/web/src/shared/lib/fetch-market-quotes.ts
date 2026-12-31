import {
  type MarketQuoteSnapshot,
  type MarketQuotesResponse,
  MarketQuotesResponseSchema,
  resolveQuoteTimes,
} from "@kanon/core";
import { buildMarketHeaders, marketConfigFingerprint } from "./client-provider-storage";
import { kanonFetch } from "./kanon-fetch";

export const QUOTE_CACHE_TTL_MS = 15_000;
export const QUOTE_POLL_MS = 60_000;

export function quoteCacheKey(tickerKey: string, providerFingerprint: string): string {
  return `${providerFingerprint}|${tickerKey}`;
}

export function oldestQuoteTime(
  quotes: Record<string, MarketQuoteSnapshot>,
  fallback: string | null,
): string | null {
  let oldest: number | null = null;
  for (const quote of Object.values(quotes)) {
    const at = Date.parse(quote.asOf);
    if (!Number.isNaN(at) && (oldest === null || at < oldest)) oldest = at;
  }
  return oldest === null ? fallback : new Date(oldest).toISOString();
}

export function mergeQuoteSnapshot<
  S extends { quotes: Record<string, MarketQuoteSnapshot>; fetchedAt: string | null },
>(prev: S, next: Record<string, MarketQuoteSnapshot>): S {
  const quotes = { ...prev.quotes, ...next };
  return { ...prev, quotes, fetchedAt: oldestQuoteTime(quotes, prev.fetchedAt) };
}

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
  const prefix = tickerKey.includes("|") ? tickerKey.slice(0, tickerKey.indexOf("|") + 1) : "";
  for (const [ticker, quote] of Object.entries(data.quotes)) {
    responseCache.set(`${prefix}${ticker}`, {
      data: { ...data, quotes: { [ticker]: quote }, missingTickers: [] },
      storedAt: now,
    });
  }
}

export async function fetchMarketQuotes(tickerKey: string, force: boolean, signal: AbortSignal) {
  const provider = marketConfigFingerprint();
  const url = `/api/market/quotes?tickers=${encodeURIComponent(tickerKey)}${force ? "&refresh=1" : ""}`;
  const res = await kanonFetch(url, MarketQuotesResponseSchema, {
    headers: buildMarketHeaders(),
    fallbackError: "实时行情暂不可用",
    signal,
  });
  if (signal.aborted || marketConfigFingerprint() !== provider) {
    return { ok: false, status: 0, code: "ABORTED", error: "行情请求已取消" } as const;
  }
  if (!res.ok) return res;
  const data = {
    ...res.data,
    fetchedAt: oldestQuoteTime(res.data.quotes, res.data.fetchedAt) ?? res.data.fetchedAt,
  };
  rememberQuotes(quoteCacheKey(tickerKey, provider), data);
  return { ...res, data };
}

export function readCachedQuotesForCurrentProvider(tickerKey: string) {
  return readFreshQuotes(quoteCacheKey(tickerKey, marketConfigFingerprint()));
}

export interface QuoteFreshnessInput {
  fetchedAt: string | null;
  settled: boolean;
  unavailable: boolean;
  error?: string | null;
  missingCount?: number;
}

export function quoteClock(iso: string | null | undefined, withZone = false): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return null;
  const offset = -at.getTimezoneOffset();
  const local = new Date(at.getTime() + offset * 60000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
  if (!withZone) return local;
  const minutes = Math.abs(offset) % 60;
  const zone = `UTC${offset < 0 ? "−" : "+"}${Math.floor(Math.abs(offset) / 60)}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
  return `${local} ${zone}`;
}

export function quoteStamp(
  quote: Pick<MarketQuoteSnapshot, "timeBasis" | "asOf" | "retrievedAt">,
): string {
  const { quoteAsOf, retrievedAt } = resolveQuoteTimes(quote);
  const marketTime = quoteClock(quoteAsOf, true);
  if (marketTime) return `报价时间 ${marketTime}`;
  const retrieved = quoteClock(retrievedAt, true);
  return retrieved ? `抓取时间 ${retrieved}` : "报价时间 — 来源未提供";
}

export function describeQuoteFreshness(
  q: QuoteFreshnessInput,
): { text: string; tone: "text-ink-muted" | "text-status-warn" } | null {
  const clock = quoteClock(q.fetchedAt);
  if (!q.settled) return { text: "行情更新中", tone: "text-ink-muted" };
  if (q.error) {
    return {
      text: clock ? `行情刷新失败 · 显示 ${clock} 的价格` : "行情获取失败 · 显示上次保存价",
      tone: "text-status-warn",
    };
  }
  if (q.unavailable || !q.fetchedAt) {
    return { text: "行情不可用 · 显示上次保存价", tone: "text-status-warn" };
  }
  if (!clock) return { text: "行情时间缺失", tone: "text-status-warn" };
  if (q.missingCount)
    return { text: `行情 ${clock} · ${q.missingCount} 家用保存价`, tone: "text-status-warn" };
  return { text: `行情 ${clock}`, tone: "text-ink-muted" };
}
