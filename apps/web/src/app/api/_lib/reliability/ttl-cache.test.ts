import assert from "node:assert/strict";
import test from "node:test";
import { createTtlCache } from "./ttl-cache";

test("ttl cache returns stored values until they expire", () => {
  let clock = 0;
  const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 5, now: () => clock });
  cache.set("a", "parsed");
  clock = 99;
  assert.equal(cache.get("a"), "parsed");
  clock = 100;
  assert.equal(cache.get("a"), undefined);
});

test("ttl cache evicts the oldest entry beyond capacity", () => {
  const cache = createTtlCache<number>({ ttlMs: 1000, maxEntries: 2, now: () => 0 });
  cache.set("a", 1);
  cache.set("b", 2);
  cache.set("c", 3);
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.get("b"), 2);
  assert.equal(cache.get("c"), 3);
});
