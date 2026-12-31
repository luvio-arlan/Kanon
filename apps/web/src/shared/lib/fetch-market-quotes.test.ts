import assert from "node:assert/strict";
import test from "node:test";
import { marketConfigFingerprint, writeMarketConfig } from "./client-provider-storage";
import {
  describeQuoteFreshness,
  fetchMarketQuotes,
  mergeQuoteSnapshot,
  oldestQuoteTime,
  QUOTE_CACHE_TTL_MS,
  quoteCacheKey,
  quoteStamp,
  readCachedQuotesForCurrentProvider,
  readFreshQuotes,
  rememberQuotes,
} from "./fetch-market-quotes";

const response = {
  quotes: {},
  missingTickers: [],
  activeSource: "none" as const,
  fetchedAt: "2026-12-17T00:00:00.000Z",
};

test("quotes are reused within the TTL and refetched after it", () => {
  rememberQuotes("NVDA,MU", response, 1_000);
  assert.equal(
    readFreshQuotes("NVDA,MU", 1_000 + QUOTE_CACHE_TTL_MS)?.fetchedAt,
    response.fetchedAt,
  );
  assert.equal(readFreshQuotes("NVDA,MU", 1_001 + QUOTE_CACHE_TTL_MS), null);
  assert.equal(readFreshQuotes("AAPL", 1_000), null);
});

test("merged quotes keep the oldest fetch time instead of stamping now", () => {
  const quote = (ticker: string, asOf: string) =>
    ({ ticker, asOf }) as unknown as import("@kanon/core").MarketQuoteSnapshot;
  const merged = mergeQuoteSnapshot(
    {
      quotes: { NVDA: quote("NVDA", "2026-12-18T09:30:00.000Z") },
      fetchedAt: "2026-12-18T09:30:00.000Z",
    },
    { MU: quote("MU", "2026-12-18T08:00:00.000Z") },
  );
  assert.equal(merged.fetchedAt, "2026-12-18T08:00:00.000Z");
  assert.equal(oldestQuoteTime({}, null), null);
});

test("switching the market data key does not reuse the other provider's cached quotes", () => {
  rememberQuotes(quoteCacheKey("NVDA", "finnhub:20:abcd"), response, 5_000);
  assert.notEqual(readFreshQuotes(quoteCacheKey("NVDA", "finnhub:20:abcd"), 5_000), null);
  assert.equal(readFreshQuotes(quoteCacheKey("NVDA", "default"), 5_000), null);
});

test("a failed quote refresh is distinguishable from loading and from no data", () => {
  assert.equal(
    describeQuoteFreshness({ settled: false, unavailable: true, fetchedAt: null })?.text,
    "行情更新中",
  );
  assert.match(
    describeQuoteFreshness({
      settled: true,
      unavailable: false,
      fetchedAt: "2026-12-18T01:02:00Z",
      error: "网络连接失败",
    })?.text ?? "",
    /刷新失败/,
  );
  assert.match(
    describeQuoteFreshness({ settled: true, unavailable: true, fetchedAt: null })?.text ?? "",
    /不可用/,
  );
});
test("partial quote batches label saved prices separately and expose the calendar date", () => {
  const stamp = describeQuoteFreshness({
    settled: true,
    unavailable: false,
    fetchedAt: "2025-12-17T12:10:00Z",
    missingCount: 2,
  });
  assert.match(stamp?.text ?? "", /2025.*2 家.*保存价/);
  assert.equal(stamp?.tone, "text-status-warn");
});
test("marks retrieval time and never describes it as the exchange time", () => {
  const asOf = "2026-12-30T22:16:00.000Z";
  assert.match(quoteStamp({ asOf, timeBasis: "market" }), /^报价时间 2026.*UTC/);
  assert.match(quoteStamp({ asOf, timeBasis: "retrieved" }), /^抓取时间 2026.*UTC/);
  assert.match(quoteStamp({ asOf: "", retrievedAt: asOf }), /^抓取时间 2026.*UTC/);
  assert.equal(quoteStamp({ asOf: "" }), "报价时间 — 来源未提供");
});
function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  };
}

test("a late response cannot enter the cache after rotating keys with the same suffix", async (t) => {
  const original = globalThis.fetch;
  Object.assign(globalThis, {
    window: { localStorage: fakeStorage(), sessionStorage: fakeStorage() },
  });
  t.after(() => {
    globalThis.fetch = original;
    Reflect.deleteProperty(globalThis, "window");
  });
  globalThis.fetch = async () => Response.json(response);
  const config = { provider: "fmp" as const, apiKey: "a-tail" };
  assert.ok(writeMarketConfig(config));
  const first = marketConfigFingerprint();
  const quote = fetchMarketQuotes("ROTATE", false, new AbortController().signal);
  assert.ok(writeMarketConfig({ ...config, apiKey: "b-tail" }));
  const result = await quote;
  assert.equal(readCachedQuotesForCurrentProvider("ROTATE"), null);
  assert.equal(result.ok, false);
  assert.notEqual(marketConfigFingerprint(), first);
  assert.doesNotMatch(first, /tail/);
});

test("a cancelled response cannot overwrite the fresh quote cache", async (t) => {
  const original = globalThis.fetch;
  const cancelled = new AbortController();
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async () => {
    cancelled.abort();
    return Response.json(response);
  };
  const result = await fetchMarketQuotes("CANCEL", true, cancelled.signal);
  assert.equal(readCachedQuotesForCurrentProvider("CANCEL"), null);
  assert.equal(result.ok, false);
});
