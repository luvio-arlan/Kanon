import assert from "node:assert/strict";
import test from "node:test";
import {
  calendarQuarterLabel,
  localDayOf,
  localDayShiftedByYears,
  parseNumberField,
} from "./input-values";

test("localDayOf formats the local calendar day, not the UTC day", () => {
  assert.equal(localDayOf(new Date(2026, 0, 5, 1, 30)), "2026-01-05");
});

test("localDayShiftedByYears clamps Feb 29 on non-leap years", () => {
  assert.equal(localDayShiftedByYears(1, new Date(2028, 1, 29)), "2029-02-28");
  assert.equal(localDayShiftedByYears(-1, new Date(2028, 1, 29)), "2027-02-28");
});

test("calendarQuarterLabel labels calendar quarters as CY", () => {
  assert.equal(calendarQuarterLabel(new Date(2026, 3, 1)), "CY26 Q2");
});

test("blank and non-numeric input is rejected, never coerced to 0", () => {
  assert.deepEqual(parseNumberField(""), { ok: false });
  assert.deepEqual(parseNumberField("  "), { ok: false });
  assert.deepEqual(parseNumberField("abc"), { ok: false });
});

test("zero is a valid value and bounds are enforced", () => {
  assert.deepEqual(parseNumberField("0"), { ok: true, value: 0 });
  assert.deepEqual(parseNumberField("101", { max: 100 }), { ok: false });
  assert.deepEqual(parseNumberField("1", { min: 1, max: 99 }), { ok: true, value: 1 });
});

test("financial inputs preserve signs, decimal commas, grouping and full-width digits", () => {
  for (const [raw, value] of [
    ["－１，２００．５０", -1200.5],
    ["12,5", 12.5],
    ["−.25", -0.25],
    ["1,200", 1200],
    ["０．０", 0],
  ] as const) {
    assert.deepEqual(parseNumberField(raw), { ok: true, value }, raw);
  }
  for (const raw of ["1,23,45", "0x10", "1 2", "12%", "1,2.3", "1e309"])
    assert.deepEqual(parseNumberField(raw), { ok: false }, raw);
  assert.deepEqual(parseNumberField("１０１", { max: 100 }), { ok: false });
});
