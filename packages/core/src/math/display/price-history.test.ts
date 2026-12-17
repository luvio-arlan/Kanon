import { describe, expect, it } from "vitest";
import { stitchLatestPrice } from "./price-history";

const series = [
  { label: "M1", price: 100 },
  { label: "M2", price: 104 },
];

describe("stitchLatestPrice", () => {
  it("replaces the last point when the move is plausible", () => {
    expect(stitchLatestPrice(series, { label: "今日", price: 110 })?.at(-1)).toEqual({
      label: "今日",
      price: 110,
    });
  });

  it("refuses to join a quote to a series it does not belong to", () => {
    expect(stitchLatestPrice(series, { label: "今日", price: 831 })).toBeNull();
    expect(stitchLatestPrice([], { label: "今日", price: 10 })).toBeNull();
  });
});
