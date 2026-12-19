import assert from "node:assert/strict";
import test from "node:test";
import { benchmarkRequestUrl, isBenchmarkPriceStale } from "./benchmark-price-basis";

test("small price moves do not invalidate benchmarks; material ones are flagged", () => {
  assert.equal(isBenchmarkPriceStale(100, 100.5), false);
  assert.equal(isBenchmarkPriceStale(100, 103), true);
  assert.equal(isBenchmarkPriceStale(null, 103), false);
});

test("benchmark URL only carries a price when the user asks to reprice", () => {
  assert.equal(benchmarkRequestUrl("NVDA", null), "/api/market/benchmarks?ticker=NVDA");
  assert.equal(benchmarkRequestUrl("NVDA", 120), "/api/market/benchmarks?ticker=NVDA&price=120");
});
