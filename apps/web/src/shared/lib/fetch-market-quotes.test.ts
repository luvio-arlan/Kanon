import assert from "node:assert/strict";
import test from "node:test";
import { QUOTE_CACHE_TTL_MS, readFreshQuotes, rememberQuotes } from "./fetch-market-quotes";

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
