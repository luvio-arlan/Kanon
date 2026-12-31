import { expect, it } from "vitest";
import { effectiveQuoteBasis, resolveQuoteTimes, resolveUsableQuote } from "./scenario-signals";

const q = {
  ticker: "MU",
  currency: "USD",
  regularPrice: 100,
  previousClose: 95,
  regularChangePct: 5.26,
  preMarketPrice: 102,
  preMarketChangePct: 2,
  postMarketPrice: 99,
  postMarketChangePct: -1,
};

it("binds the quote change and baseline to the price actually used", () => {
  for (const [sessionState, effectivePrice, kind, changePct, baseline] of [
    ["PRE", 102, "pre", 2, 100],
    ["POST", 99, "post", -1, 100],
    ["CLOSED", 99, "post", -1, 100],
    ["REGULAR", 100, "regular", 5.26, 95],
    ["PRE", 100, "regular", 5.26, 95],
    ["REGULAR", 104, "trade", null, null],
  ] as const) {
    expect(effectiveQuoteBasis({ ...q, sessionState, effectivePrice })).toMatchObject({
      kind,
      changePct,
      baseline,
    });
  }
  expect(
    effectiveQuoteBasis({
      ...q,
      sessionState: "POST",
      effectivePrice: 99,
      postMarketChangePct: null,
    }).changePct,
  ).toBeNull();
});
it("rejects miskeyed, wrongly denominated and nonpositive quote anchors", () => {
  const good = { ...q, effectivePrice: 102 };
  expect(resolveUsableQuote("mu", good)).toBe(good);
  expect(resolveUsableQuote("NVDA", good)).toBeUndefined();
  expect(resolveUsableQuote("MU", { ...good, currency: "HKD" })).toBeUndefined();
  expect(resolveUsableQuote("MU", { ...good, effectivePrice: 0 })).toBeUndefined();
  expect(resolveUsableQuote("MU", { ...good, effectivePrice: 1_000_001 })).toBeUndefined();
  expect(
    resolveUsableQuote("VOD.L", { ticker: "VOD.L", effectivePrice: 112, currency: "GBp" }),
  ).toBeUndefined();
});
it("uses only the price pair shown to the researcher to compute a comparable change", () => {
  const basis = effectiveQuoteBasis({
    ...q,
    effectivePrice: 135,
    regularPrice: 135,
    previousClose: 134.94,
    regularChangePct: 0.9,
    sessionState: "REGULAR",
  });
  expect(basis.changePct).toBe(0.04);
  expect(
    effectiveQuoteBasis({ ...q, previousClose: null, effectivePrice: 100, sessionState: "REGULAR" })
      .changePct,
  ).toBeNull();
});
it("keeps a retrieval-only timestamp distinct from a source quote in every view", () => {
  const asOf = "2026-12-21T11:06:00Z";
  const retrievedAt = "2026-12-21T11:07:00Z";
  expect(resolveQuoteTimes({ asOf, timeBasis: "retrieved" })).toEqual({
    quoteAsOf: null,
    retrievedAt: asOf,
  });
  expect(resolveQuoteTimes({ asOf, retrievedAt })).toEqual({ quoteAsOf: asOf, retrievedAt });
  expect(resolveQuoteTimes({ asOf, retrievedAt, timeBasis: "retrieved" })).toEqual({
    quoteAsOf: null,
    retrievedAt,
  });
});
