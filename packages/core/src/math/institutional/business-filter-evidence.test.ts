import { describe, expect, it } from "vitest";
import {
  describeBusinessFilterFacts,
  detectBusinessFilterConflicts,
} from "./business-filter-evidence";

const year = (fiscalYear: string, grossMarginPct: number, netIncome: number, fcf: number) => ({
  fiscalYear,
  revenue: 100,
  grossProfit: grossMarginPct,
  grossMarginPct,
  netIncome,
  operatingCashFlow: fcf + 5,
  capex: 5,
  freeCashFlow: fcf,
  dilutedEps: 1,
  cashAndEquiv: 10,
});

const cyclical = [
  year("FY2022", 45.2, 8.7, 3.1),
  year("FY2023", -9.1, -5.8, -6.1),
  year("FY2024", 22.4, 0.778, 0.121),
  year("FY2025", 42.6, 8.5, 3.0),
];

describe("detectBusinessFilterConflicts", () => {
  it("flags a passed pricing-power and capital-return verdict that the 10-K history contradicts", () => {
    const conflicts = detectBusinessFilterConflicts(
      { pricingPower: "pass", capitalReturn: "pass" },
      cyclical,
    );
    expect(conflicts.map((c) => c.key)).toEqual(["pricingPower", "capitalReturn"]);
    expect(conflicts[0]?.message).toContain("FY2023 毛利率为 -9.1%");
    expect(conflicts[1]?.message).toContain("FY2022–FY2025");
  });

  it("stays silent when the verdict is already cautious or the evidence supports it", () => {
    expect(
      detectBusinessFilterConflicts({ pricingPower: "watch", capitalReturn: "veto" }, cyclical),
    ).toEqual([]);
    const steady = [year("FY2023", 60, 10, 9), year("FY2024", 61, 11, 10)];
    expect(
      detectBusinessFilterConflicts({ pricingPower: "pass", capitalReturn: "pass" }, steady),
    ).toEqual([]);
  });

  it("needs at least two fiscal years before judging", () => {
    expect(
      detectBusinessFilterConflicts(
        { pricingPower: "pass", capitalReturn: "pass" },
        cyclical.slice(1, 2),
      ),
    ).toEqual([]);
  });
});

describe("describeBusinessFilterFacts", () => {
  it("states the worst year, the margin floor and cash conversion without a verdict", () => {
    const rows = cyclical.map((row, i) => ({ ...row, revenue: [100, 50, 80, 120][i] ?? 100 }));
    const facts = describeBusinessFilterFacts(rows);
    expect(facts.map((f) => f.key)).toEqual(["recurringRevenue", "pricingPower", "capitalReturn"]);
    expect(facts[0]?.text).toContain("-50.0%");
    expect(facts[1]?.text).toContain("-9.1%");
  });

  it("omits a fact whose figures are missing instead of printing zero", () => {
    const rows = cyclical.map((row) => ({ ...row, revenue: null, grossMarginPct: null }));
    const keys = describeBusinessFilterFacts(rows).map((f) => f.key);
    expect(keys).not.toContain("recurringRevenue");
    expect(keys).not.toContain("pricingPower");
    expect(describeBusinessFilterFacts([])).toEqual([]);
  });
});
