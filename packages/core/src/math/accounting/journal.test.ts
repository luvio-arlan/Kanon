import { describe, expect, it } from "vitest";
import {
  buildTrialBalance,
  decimalToMicros,
  diffPostings,
  type GeneralLedgerAccount,
  microsToDecimal,
  negatePostings,
  postTransaction,
} from "./journal";

const base = { quantity: 10, price: 25.5, fees: 1.25, fxToBase: 1, realizedPnl: null };
const sum = (legs: ReadonlyMap<string, bigint>) => [...legs.values()].reduce((a, b) => a + b, 0n);

describe("double-entry postings", () => {
  it.each(["deposit", "withdraw", "buy", "sell", "dividend"] as const)(
    "balances a %s to zero for awkward amounts",
    (action) => {
      const values = [0.0001, 1 / 3, 7.77, 123_456.789, 987_654_321.123];
      for (const [i, quantity] of values.entries()) {
        for (const fxToBase of [1, 0.127_83, 7.8123]) {
          const price = values[(i * 2) % 4] ?? 1;
          const tx = { action, quantity, price, fees: price / 7, fxToBase, realizedPnl: -price };
          expect(sum(postTransaction(tx)), JSON.stringify(tx)).toBe(0n);
        }
      }
    },
  );

  it("capitalises buy fees and splits sale proceeds into cost and gain", () => {
    expect(postTransaction({ ...base, action: "buy" }).get("securities")).toBe(256_250_000n);
    const sell = postTransaction({ ...base, action: "sell", realizedPnl: 40 });
    expect(sell.get("cash")).toBe(253_750_000n);
    expect(sell.get("realized_pnl")).toBe(-40_000_000n);
    expect(sell.get("securities")).toBe(-213_750_000n);
  });

  it("converts to the base currency before posting", () => {
    const legs = postTransaction({ ...base, action: "dividend", fees: 0, fxToBase: 0.128 });
    expect(legs.get("cash")).toBe(32_640_000n);
  });

  it("diffs only material changes and nets a reversal to nothing", () => {
    const booked = postTransaction({ ...base, action: "sell", realizedPnl: 40 });
    const restated = postTransaction({ ...base, action: "sell", realizedPnl: 31 });
    expect([...diffPostings(restated, booked)]).toEqual([
      ["securities", -9_000_000n],
      ["realized_pnl", 9_000_000n],
    ]);
    const noisy = new Map(booked).set("cash", (booked.get("cash") ?? 0n) + 1n);
    expect(diffPostings(noisy, booked).size).toBe(0);
    expect(sum(new Map([["a", sum(booked) + sum(negatePostings(booked))]]))).toBe(0n);
  });

  it("round-trips exact decimals", () => {
    for (const text of ["0.000001", "-1234567890.123456", "99999999999999.990000"]) {
      expect(microsToDecimal(decimalToMicros(text))).toBe(text);
    }
    expect(decimalToMicros("12.5")).toBe(12_500_000n);
    expect(() => decimalToMicros("NaN")).toThrow();
  });
});

describe("trial balance", () => {
  const totals = new Map<GeneralLedgerAccount, bigint>([
    ["cash", 600_000_000n],
    ["securities", 450_000_000n],
    ["capital", -1_000_000_000n],
    ["realized_pnl", -60_000_000n],
    ["fees", 10_000_000n],
  ]);

  it("ties cash and cost back to the account", () => {
    const tb = buildTrialBalance({ totals, entryCount: 3, cashBalance: 600, positionsCost: 450 });
    expect(tb).toMatchObject({ balanced: true, capital: 1000, realizedPnl: 60, fees: 10 });
    expect(tb.cash + tb.securitiesAtCost).toBe(tb.capital + tb.realizedPnl - tb.fees);
  });

  it("flags a difference instead of hiding it", () => {
    const tb = buildTrialBalance({ totals, entryCount: 3, cashBalance: 590, positionsCost: 450 });
    expect(tb).toMatchObject({ balanced: false, cashDifference: 10, costDifference: 0 });
  });
});
