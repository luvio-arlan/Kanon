import assert from "node:assert/strict";
import test from "node:test";
import { currencyPrefix, formatTargetPrice, targetPriceDecimals } from "@kanon/ui/format-money";

test("target prices keep the same precision in the model, sidebar and lists", () => {
  for (const [price, decimals, text] of [
    [624.63, 1, "624.6"],
    [950, 0, "950"],
    [1150.81, 1, "1,150.8"],
    [36.46, 1, "36.5"],
    [1.28, 2, "1.28"],
    [0.51, 2, "0.51"],
  ] as const) {
    assert.equal(targetPriceDecimals(price), decimals);
    for (const currency of ["USD", "HKD"]) {
      assert.equal(formatTargetPrice(price, currency), currencyPrefix(currency) + text);
    }
  }
  assert.equal(formatTargetPrice(null, "HKD"), "—");
});
