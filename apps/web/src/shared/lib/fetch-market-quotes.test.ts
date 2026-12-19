import assert from "node:assert/strict";
import test from "node:test";
import {
  describeQuoteFreshness,
  mergeQuoteSnapshot,
  oldestQuoteTime,
  QUOTE_CACHE_TTL_MS,
  quoteCacheKey,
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
