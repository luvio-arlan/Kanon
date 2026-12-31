import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultManualRows, createEmptyManualRow } from "./manual-financials-helpers";

const march2026 = new Date(2026, 2, 15);

test("default manual rows follow a January fiscal year end instead of the calendar year", () => {
  const nvdaRows = createDefaultManualRows(1, march2026).map((r) => r.fiscalYear);
  assert.deepEqual(nvdaRows, ["FY2024", "FY2025", "FY2026"]);
  const calendarRows = createDefaultManualRows(12, march2026).map((r) => r.fiscalYear);
  assert.deepEqual(calendarRows, ["FY2023", "FY2024", "FY2025"]);
});

test("a new manual row continues after the latest existing fiscal year", () => {
  const next = createEmptyManualRow(
    [{ fiscalYear: "FY2025" }, { fiscalYear: "FY2026" }],
    1,
    march2026,
  );
  assert.equal(next.fiscalYear, "FY2027");
  assert.equal(createEmptyManualRow([], 1, march2026).fiscalYear, "FY2027");
});

import {
  createFinancialDraft,
  selectReportingCurrency,
  validateFinancialDraft,
} from "./manual-financials-editor";

test("currency drafts never relabel an amount and require a real exchange rate", () => {
  const usd = createFinancialDraft(null, 12, march2026);
  const first = usd.active.rows[0];
  if (!first) throw new Error("row");
  first.revenueB = "102";
  const hkd = selectReportingCurrency(usd, "HKD");
  assert.equal(hkd.active.fxToUsd, "");
  assert.equal(hkd.active.rows[0]?.revenueB, "");
  assert.match(validateFinancialDraft(hkd.active, "发行人").error ?? "", /汇率/);
  hkd.active.fxToUsd = "0.125";
  const hkrow = hkd.active.rows[0];
  if (!hkrow) throw new Error("row");
  hkrow.revenueB = "86";
  assert.equal(validateFinancialDraft(hkd.active, "发行人").input?.annuals[0]?.revenue, 86e9);
  const returned = selectReportingCurrency(hkd, "USD");
  assert.equal(returned.active.rows[0]?.revenueB, "102");
  assert.equal(returned.active.fxToUsd, "1");
  const again = selectReportingCurrency(returned, "HKD");
  assert.equal(again.active.rows[0]?.revenueB, "86");
  assert.equal(again.active.fxToUsd, "0.125");
});
test("a partially adopted legacy year requires original per-share data before resaving", () => {
  const source = {
    reportingCurrency: "HKD",
    fxToUsd: 0.128,
    adrRatio: 4,
    annuals: [
      {
        fiscalYear: "FY2025",
        nativeValues: { revenue: 90e9 },
        revenue: 11.52e9,
        grossProfit: null,
        grossMarginPct: null,
        netIncome: null,
        operatingCashFlow: null,
        capex: null,
        freeCashFlow: null,
        dilutedEps: 1.66,
        dilutedShares: 20e6,
      },
    ],
  };
  const { active } = createFinancialDraft(source, 12, march2026);
  const row = active.rows[0];
  if (!row) throw new Error("row");
  assert.equal(row.revenueB, "90");
  assert.equal(row.eps, "");
  assert.equal(row.dilutedSharesM, "");
  assert.match(validateFinancialDraft(active, "发行人").error ?? "", /原币/);
  row.eps = "3.25";
  row.dilutedSharesM = "80";
  assert.equal(validateFinancialDraft(active, "发行人").input?.annuals[0]?.dilutedEps, 3.25);
});
test("a loss-making business can report negative gross margin and preserve its original year end", () => {
  const { active } = createFinancialDraft(null, 12, march2026);
  const r = active.rows.at(-1);
  if (!r) throw new Error("row");
  r.grossMarginPct = "－９．１";
  r.revenueB = "15.54";
  r.initialYear = r.fiscalYear;
  r.periodEndDate = "2025-01-27";
  const data = validateFinancialDraft(active, "MU");
  assert.equal(data.input?.annuals.at(-1)?.grossMarginPct, -9.1);
  assert.equal(data.input?.annuals.at(-1)?.periodEndDate, "2025-01-27");
});
