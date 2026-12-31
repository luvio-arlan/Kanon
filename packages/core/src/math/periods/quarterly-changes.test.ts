import { describe, expect, it } from "vitest";
import { analyzeSecForensics, getStaticSampleDossier, quarterlyChanges } from "../../index";

const sample = getStaticSampleDossier("nvda")?.secSnapshot;
if (!sample?.quarterlies[0]) throw new Error("sample");
const a = {
  ...sample.quarterlies[0],
  periodLabel: "FY26 Q1",
  endDate: "2025-04-30",
  revenue: 100,
  grossMarginPct: 72.4,
};
const b = {
  ...a,
  periodLabel: "FY2027 Q1",
  endDate: "2026-04-30",
  revenue: 125,
  grossMarginPct: 75,
  revenueYoYPct: 20,
  grossMarginYoYBps: 255,
};

describe("published quarterly changes", () => {
  it("recomputes available pairs consistently with the two-period table and the forensic report", () => {
    expect(quarterlyChanges([a, b])[1]).toMatchObject({
      basis: "paired",
      row: { revenueYoYPct: 25, grossMarginYoYBps: 260 },
    });
    expect(analyzeSecForensics(sample.annuals, [a, b])).toMatchObject({
      latestQuarterRevYoYPct: 25,
      latestQuarterGmYoYBps: 260,
    });
    expect(b.grossMarginYoYBps).toBe(255);
  });
  it("distinguishes a provided snapshot from zero, duplicate, missing and conflicting inputs", () => {
    expect(quarterlyChanges([b])[0]).toMatchObject({
      basis: "snapshot",
      row: { revenueYoYPct: 20, grossMarginYoYBps: 255 },
    });
    expect(quarterlyChanges([{ ...a, revenue: 0, grossMarginPct: null }, b])[1]?.row).toMatchObject(
      { revenueYoYPct: null, grossMarginYoYBps: null },
    );
    for (const rows of [
      [a, a, b],
      [b, { ...a, endDate: b.endDate }],
      [a, b, b],
    ]) {
      expect(quarterlyChanges(rows).find((r) => r.row.periodLabel === b.periodLabel)).toMatchObject(
        { basis: "unavailable", row: { revenueYoYPct: null, grossMarginYoYBps: null } },
      );
    }
  });
});
