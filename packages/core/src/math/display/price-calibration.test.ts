import { describe, expect, it } from "vitest";
import { RefreshPricesRequestSchema } from "../../contracts/market-contracts";
import { calibrationChoice, matchesPriceChoice } from "./price-calibration";

const row = { id: "MU-a", ticker: "MU", updatedAt: "2026-12-30T22:15:00.000Z", currentPrice: 130 };
const quote = {
  ticker: "MU",
  source: "yahoo",
  currency: "USD",
  regularPrice: 150,
  sessionState: "POST",
  postMarketPrice: 152.75,
  preMarketPrice: null,
  effectivePrice: 152.75,
  previousClose: 149,
  regularChangePct: 0.67,
  preMarketChangePct: null,
  postMarketChangePct: 1.83,
} as const;

describe("batch price choices", () => {
  it("pairs each amount with the actual session selected, including a regular-only confirmation", () => {
    const regular = calibrationChoice(row, quote, "regular");
    expect(regular).toMatchObject({ price: 150, basis: "regular" });
    const extended = calibrationChoice(row, quote, "extended");
    expect(extended).toMatchObject({ price: 152.75, basis: "post" });
    expect(extended && matchesPriceChoice(extended, extended)).toBe(true);
    expect(extended && matchesPriceChoice(extended, regular)).toBe(false);
  });
  it("rejects stale, mismatched, unpriced, sub-cent, and unchanged choices", () => {
    const a = calibrationChoice(row, quote, "extended");
    expect(a).toBeTruthy();
    if (!a) return;
    for (const edits of [
      { price: 152.76 },
      { thesisId: "MU-b" },
      { source: "fmp" as const },
      { basis: "regular" as const },
      { expectedUpdatedAt: "2026-12-30T23:00:00.000Z" },
    ]) {
      expect(matchesPriceChoice(a, { ...a, ...edits })).toBe(false);
    }
    for (const edits of [
      { currency: "EUR" },
      { ticker: "AMD" },
      { effectivePrice: 0.003 },
      { effectivePrice: 130 },
      { effectivePrice: Number.NaN },
    ]) {
      expect(calibrationChoice(row, { ...quote, ...edits }, "extended")).toBeNull();
    }
    expect(calibrationChoice(row, { ...quote, regularPrice: 1_000_001 }, "regular")).toBeNull();
  });
  it("cannot turn a missing, mistaken or repeated selection into a bulk overwrite", () => {
    const choice = calibrationChoice(row, quote, "extended");
    for (const selection of [undefined, [], [choice, choice], [{ ...choice, price: -1 }]]) {
      expect(RefreshPricesRequestSchema.safeParse({ mode: "extended", selection }).success).toBe(
        false,
      );
    }
    expect(
      RefreshPricesRequestSchema.safeParse({ mode: "extended", selection: [choice] }).success,
    ).toBe(true);
  });
});
