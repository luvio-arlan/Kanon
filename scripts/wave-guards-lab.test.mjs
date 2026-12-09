import assert from "node:assert/strict";
import { BACKTEST_CONFIG_FILES, checkG52BacktestConfigNoLeverage } from "./wave-guards-lab.mjs";

const [rel] = BACKTEST_CONFIG_FILES;
const clean = `const S = z.object({ kind: z.literal("dca"), targetWeightPct: z.number().max(100) }).strict();`;

const okErrors = [];
checkG52BacktestConfigNoLeverage({ [rel]: clean }, okErrors);
assert.equal(okErrors.length, 0);

for (const bad of [
  `z.object({ leverage: z.number() })`,
  `z.object({ "marginRatio": z.number() })`,
  `z.object({ allowShort: z.boolean(), short: z.boolean() })`,
  `z.object({ side: z.enum(["long", "short"]) })`,
  `z.object({ borrowRatePct: z.number() })`,
  `interface Cfg { leveraged: boolean }`,
]) {
  const errors = [];
  checkG52BacktestConfigNoLeverage({ [rel]: bad }, errors);
  assert.ok(errors.length > 0, `expected G52 to reject: ${bad}`);
}

const missing = [];
checkG52BacktestConfigNoLeverage({}, missing);
assert.equal(missing.length, 1);
