import { describe, expect, it } from "vitest";
import { isoPricePrefix, tickerPricePrefix } from "./price-prefix";

describe("tickerPricePrefix", () => {
  it.each([
    ["NVDA", "$"],
    ["0700.HK", "HK$"],
    ["600519.SS", "¥"],
    ["7203.T", "JPY "],
  ])("labels %s prices as %s", (ticker, prefix) => {
    expect(tickerPricePrefix(ticker)).toBe(prefix);
  });

  it("falls back to the ISO code so an unknown currency is never shown as dollars", () => {
    expect(isoPricePrefix("SEK")).toBe("SEK ");
  });
});
