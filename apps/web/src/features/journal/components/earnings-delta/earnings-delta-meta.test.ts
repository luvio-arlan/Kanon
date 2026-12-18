import assert from "node:assert/strict";
import test from "node:test";
import { nextFiscalQuarter } from "./earnings-delta-meta";

test("nextFiscalQuarter leaves the year blank without history instead of guessing the calendar year", () => {
  assert.deepEqual(nextFiscalQuarter(null), { fiscalYear: "", fiscalPeriod: "Q1" });
});

test("nextFiscalQuarter follows the company's own fiscal sequence", () => {
  assert.deepEqual(nextFiscalQuarter({ fiscalYear: 2026, fiscalPeriod: "Q2" }), {
    fiscalYear: "2026",
    fiscalPeriod: "Q3",
  });
  assert.deepEqual(nextFiscalQuarter({ fiscalYear: 2026, fiscalPeriod: "Q4" }), {
    fiscalYear: "2027",
    fiscalPeriod: "Q1",
  });
  assert.deepEqual(nextFiscalQuarter({ fiscalYear: 2026, fiscalPeriod: "FY" }), {
    fiscalYear: "2027",
    fiscalPeriod: "Q1",
  });
});
