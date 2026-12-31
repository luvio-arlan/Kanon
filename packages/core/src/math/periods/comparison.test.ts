import { describe, expect, it } from "vitest";
import { compareFinancialPeriods, financialPeriods, getStaticSampleDossier } from "../../index";

const sample = getStaticSampleDossier("nvda")?.secSnapshot;
if (!sample?.annuals[0] || !sample.quarterlies[0]) throw new Error("sample");
const first = sample.annuals[0];
const q = sample.quarterlies[0];

describe("period comparison", () => {
  it("matches the actual fiscal quarter, preserves the two source values and reports a cash flow gap", () => {
    const periods = financialPeriods(sample, "quarter");
    expect(periods.at(-1)?.label).toBe("FY2027 Q3");
    const result = compareFinancialPeriods(sample, "FY26 Q2", "FY2027 Q2");
    expect(result).toMatchObject({
      from: "FY2026 Q2",
      to: "FY2027 Q2",
      fromEnd: "2025-07-27",
      toEnd: "2026-07-26",
      source: "cached-seed",
      fetchedAt: sample.fetchedAt,
    });
    expect(result?.rows.find((r) => r.key === "revenue")).toMatchObject({
      from: 46743000000,
      to: 96221000000,
      delta: 105.9,
    });
    expect(result?.rows.find((r) => r.key === "grossMarginPct")?.delta).toBe(260);
    expect(result?.rows.find((r) => r.key === "operatingCashFlow")?.reason).toContain("缺少");
    expect(result?.finding).not.toContain("方向相反");
    expect(result?.finding).toContain("营收 +105.9%");
    expect(result?.finding).toContain("毛利率 +260bps");
    expect(result?.nextCheck).toContain("两期均缺少经营现金流");
    expect(result?.nextCheck).toContain("现金流量表");
    expect(result?.nextCheck).not.toContain("缺少净利润");
  });
  it("names the actual missing line and period even when receivables outpace sales", () => {
    const a = {
      ...first,
      fiscalYear: "FY2024",
      periodEndDate: "2024-01-28",
      revenue: 100,
      accountsReceivable: 10,
      netIncome: 0,
      operatingCashFlow: 50,
    };
    const b = {
      ...a,
      fiscalYear: "FY2025",
      periodEndDate: "2025-01-26",
      revenue: 110,
      netIncome: null,
    };
    const compare = (end: typeof b) =>
      compareFinancialPeriods({ ...sample, annuals: [a, end] }, "FY2024", "FY2025");
    const report = compare(b);
    expect(report?.nextCheck).toContain("FY2025 缺少净利润");
    expect(report?.nextCheck).toContain("利润表");
    expect(report?.nextCheck).not.toContain("自由现金流");
    const fast = compare({ ...b, accountsReceivable: 15 });
    expect(fast?.finding).toContain("应收账款增速高于营收");
    expect(fast?.nextCheck).toContain("FY2025 缺少净利润");
    expect(fast?.nextCheck).toContain("期后回款");
  });
  it("refuses to compare calendar and fiscal labels, reversed and duplicate periods", () => {
    const quarterlies = [
      { ...q, periodLabel: "2026 Q1" },
      { ...q, periodLabel: "2026 Q2" },
    ];
    const sec = { ...sample, quarterlies };
    expect(compareFinancialPeriods(sec, "FY2026 Q1", "FY2026 Q2")).toBeNull();
    expect(compareFinancialPeriods(sec, "CY2026 Q1", "CY2026 Q2")).toBeNull();
    expect(compareFinancialPeriods(sample, "FY2026", "FY2026 Q2")).toBeNull();
    expect(compareFinancialPeriods(sample, "FY2026", "FY2025")).toBeNull();
    expect(
      compareFinancialPeriods(
        { ...sample, annuals: [...sample.annuals, first] },
        "FY2023",
        "FY2026",
      ),
    ).toBeNull();
  });
  it("keeps signed losses, zero baselines, missing data and basis points separate", () => {
    const a = {
      ...first,
      fiscalYear: "FY2024",
      periodEndDate: "2024-01-28",
      revenue: 0,
      grossMarginPct: 0,
      operatingCashFlow: 50,
      netIncome: -50,
      inventory: null,
    };
    const b = {
      ...a,
      fiscalYear: "FY2025",
      periodEndDate: "2025-01-26",
      revenue: 10,
      grossMarginPct: -1.5,
      operatingCashFlow: 25,
      netIncome: -20,
      inventory: 10,
    };
    const report = compareFinancialPeriods({ ...sample, annuals: [b, a] }, "FY2024", "FY2025");
    expect(report?.rows.find((r) => r.key === "revenue")).toMatchObject({
      delta: null,
      reason: "基期为零",
    });
    expect(report?.rows.find((r) => r.key === "grossMarginPct")?.delta).toBe(-150);
    expect(report?.rows.find((r) => r.key === "inventory")?.reason).toContain("FY2024");
    expect(report?.rows.find((r) => r.key === "netIncome")?.delta).toBe(60);
    expect(report?.finding).toContain("方向相反");
  });
});
