import assert from "node:assert/strict";
import { it } from "node:test";
import { compareFinancialPeriods, getStaticSampleDossier } from "@kanon/core";
import { comparisonText } from "./comparison-format";

it("keeps units, periods, source, unrounded input and missing reasons in the copied table", () => {
  const sec = getStaticSampleDossier("nvda")?.secSnapshot;
  const report = sec && compareFinancialPeriods(sec, "FY26 Q2", "FY27 Q2");
  if (!report) throw new Error("missing sample");
  const text = comparisonText("NVDA", report);
  assert.ok(text.includes("NVDA · FY2026 Q2 → FY2027 Q2"));
  assert.ok(text.includes("样例快照"));
  assert.ok(text.includes("2026-07-26"));
  assert.ok(text.includes("46743000000 USD\t96221000000 USD\t+105.9%"));
  assert.ok(text.includes("+260bps"));
  assert.ok(text.includes("经营现金流\t—\t—\t—（缺少"));
  assert.ok(text.includes("两期均缺少经营现金流"));
  assert.ok(!text.includes("null"));
});
