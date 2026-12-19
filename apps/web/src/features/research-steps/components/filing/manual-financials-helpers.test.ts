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
