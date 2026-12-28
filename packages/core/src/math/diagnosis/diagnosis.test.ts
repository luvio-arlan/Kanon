import { describe, expect, it } from "vitest";
import { getStaticSampleDossier } from "../../db/seeds/sample-dossiers";
import type { SecAnnualFinancial, SecSnapshot, ThesisDetail } from "../../schemas/research";
import { calculateValuationScenarios, repriceValuationSummary } from "../valuation-scenarios";
import { diagnosePortfolio } from "./diagnose-portfolio";
import { diagnoseThesis } from "./diagnose-thesis";
import type { DiagnosisFinding } from "./diagnosis-types";
import { buildScenarioAxis, placeOnScenarioAxis } from "./scenario-axis";

const TODAY = "2026-12-27";

function sample(overrides: Partial<ThesisDetail> = {}): ThesisDetail {
  const dossier = getStaticSampleDossier("nvda");
  if (!dossier) throw new Error("missing sample");
  return {
    ...dossier.thesis,
    updatedAt: "2026-12-20T00:00:00.000Z",
    catalysts: [],
    hypotheses: dossier.thesis.hypotheses.map((h) => ({ ...h, status: "watching" as const })),
    ...overrides,
  };
}

function annual(fiscalYear: string, dilutedEps: number, extra: Partial<SecAnnualFinancial> = {}) {
  return {
    fiscalYear,
    periodEndDate: `${fiscalYear.slice(2)}-10-31`,
    revenue: 100,
    grossProfit: 60,
    grossMarginPct: 60,
    netIncome: 20,
    operatingCashFlow: 30,
    capex: 5,
    freeCashFlow: 25,
    dilutedEps,
    ...extra,
  };
}

function snapshot(annuals: SecAnnualFinancial[]): SecSnapshot {
  return {
    ticker: "NVDA",
    cik: "1",
    entityName: "NVIDIA",
    source: "cached-seed",
    fetchedAt: TODAY,
    filings: [],
    facts: [],
    annuals,
    quarterlies: [],
  };
}

const scenario = (currentPrice: number, bear: number, base: number, bull: number, eps = 5) =>
  calculateValuationScenarios({
    currentPrice,
    horizonYears: 3,
    bear: { eps, peMultiple: bear / eps },
    base: { eps, peMultiple: base / eps },
    bull: { eps, peMultiple: bull / eps },
  });

const ids = (findings: readonly DiagnosisFinding[]) => findings.map((f) => f.id);

describe("diagnoseThesis", () => {
  it("reports an untouched dimension as unknown instead of clear when data is absent", () => {
    const report = diagnoseThesis({ thesis: sample(), secSnapshot: null, today: TODAY });
    const accounting = report.dimensions.find((d) => d.dimension === "accounting");
    expect(accounting?.state).toBe("unknown");
    expect(accounting?.checked).toBe(0);
    expect(report.skipped.some((s) => s.reason === "尚未同步年度财报")).toBe(true);
  });

  it("puts a contradiction between a validated label and disclosed data first", () => {
    const thesis = sample();
    const hypotheses = thesis.hypotheses.map((h, i) => ({
      ...h,
      status: "validated" as const,
      kpiRule:
        i === 0
          ? { metricKey: "grossMarginPct" as const, operator: ">=" as const, targetValue: 75 }
          : h.kpiRule,
    }));
    const report = diagnoseThesis({
      thesis: { ...thesis, hypotheses, valuation: scenario(100, 60, 140, 200) },
      secSnapshot: snapshot([annual("FY2026", 5)]),
      today: TODAY,
    });
    const hit = report.findings.find((f) => f.id === `hypothesis-kpi-${hypotheses[0]?.id}`);
    expect(hit?.severity).toBe("breach");
    expect(hit?.basis.map((b) => b.value)).toEqual(["60%", ">= 75%"]);
  });

  it("does not raise a KPI finding twice once the user already flagged the hypothesis", () => {
    const thesis = sample();
    const hypotheses = thesis.hypotheses.map((h) => ({
      ...h,
      status: "warning" as const,
      kpiRule: { metricKey: "grossMarginPct" as const, operator: ">=" as const, targetValue: 75 },
    }));
    const report = diagnoseThesis({
      thesis: { ...thesis, hypotheses },
      secSnapshot: snapshot([annual("FY2026", 5)]),
      today: TODAY,
    });
    expect(ids(report.findings).filter((id) => id.startsWith("hypothesis-kpi"))).toEqual([]);
  });

  it("flags a price outside the scenario range with the prices it used", () => {
    const valuation = repriceValuationSummary(scenario(108, 90, 175, 256), 760);
    const report = diagnoseThesis({ thesis: sample({ valuation }), today: TODAY });
    const hit = report.findings.find((f) => f.id === "price-above_bull");
    expect(hit?.severity).toBe("breach");
    expect(hit?.basis).toContainEqual({ label: "建模时价格", value: "108.00", amount: 108 });
  });

  it("separates earnings growth from multiple expansion", () => {
    const input = (basePe: number, baseEps: number) => ({
      thesis: sample({
        valuation: calculateValuationScenarios({
          currentPrice: 100,
          horizonYears: 3,
          bear: { eps: 4, peMultiple: 15 },
          base: { eps: baseEps, peMultiple: basePe },
          bull: { eps: 9, peMultiple: 40 },
        }),
      }),
      secSnapshot: snapshot([annual("FY2024", 4), annual("FY2026", 5)]),
      today: TODAY,
    });
    expect(ids(diagnoseThesis(input(30, 5.2)).findings)).toContain("rerating-dependent");
    expect(ids(diagnoseThesis(input(20, 7.5)).findings)).not.toContain("rerating-dependent");
  });

  it("states a skipped check when trailing earnings are not positive", () => {
    const report = diagnoseThesis({
      thesis: sample({ valuation: scenario(100, 60, 140, 200) }),
      secSnapshot: snapshot([annual("FY2026", -1)]),
      today: TODAY,
    });
    expect(report.skipped).toContainEqual({
      check: "倍数与增速拆解",
      reason: "缺少正值的最近财年每股收益",
    });
  });

  it("asks for opposing evidence when every settled check agrees", () => {
    const base = sample().crossChecks[0];
    if (!base) throw new Error("missing check");
    const crossChecks = ["a", "b", "c"].map((id) => ({
      ...base,
      id,
      alignment: "aligned" as const,
    }));
    const report = diagnoseThesis({ thesis: sample({ crossChecks }), today: TODAY });
    expect(ids(report.findings)).toContain("one-sided-evidence");
  });

  it("requires an exit rule only for an actual position", () => {
    const none = diagnoseThesis({
      thesis: sample({ currentWeightPct: 0, disciplineEntries: [] }),
      today: TODAY,
    });
    const held = diagnoseThesis({
      thesis: sample({ currentWeightPct: 8, disciplineEntries: [] }),
      today: TODAY,
    });
    expect(ids(none.findings)).not.toContain("position-without-exit");
    expect(ids(held.findings)).toContain("position-without-exit");
  });

  it("never phrases a finding as a trade instruction", () => {
    const report = diagnoseThesis({
      thesis: sample({
        currentWeightPct: 30,
        targetMaxWeightPct: 10,
        disciplineEntries: [],
        crossChecks: [],
        valuation: repriceValuationSummary(scenario(108, 90, 175, 256), 760),
      }),
      secSnapshot: null,
      today: TODAY,
    });
    const text = report.findings.map((f) => `${f.title}${f.nextCheck}${f.question}`).join("");
    expect(text).not.toMatch(/买入|卖出|加仓|减仓|建议持有/);
    expect(report.findings.length).toBeGreaterThan(3);
  });
});

describe("diagnosePortfolio", () => {
  it("orders the review queue by severity and then by capital at stake", () => {
    const breach = { disciplineEntries: [] };
    const small = sample({ id: "small", ticker: "AAA", currentWeightPct: 2, ...breach });
    const large = sample({ id: "large", ticker: "BBB", currentWeightPct: 9, ...breach });
    const archived = sample({ id: "old", ticker: "CCC", status: "archived_veto", ...breach });
    const { queue, byThesis } = diagnosePortfolio([small, large, archived], TODAY);
    expect(queue.map((q) => q.thesisId)).toEqual(["large", "small"]);
    expect(byThesis.has("old")).toBe(false);
  });
});

describe("scenario axis", () => {
  it("centres every company on its own current price", () => {
    const rows = [scenario(100, 60, 140, 200), scenario(40, 30, 50, 70)];
    const axis = buildScenarioAxis(rows);
    expect(axis.ticks.find((t) => t.pct === 0)?.positionPct).toBe(50);
    for (const row of rows) {
      const placed = placeOnScenarioAxis(row, axis);
      expect(placed?.bear).toBeLessThan(50);
      expect(placed?.bull).toBeGreaterThan(50);
    }
  });

  it("clips an outlier instead of squeezing the other rows", () => {
    const outlier = repriceValuationSummary(scenario(108, 90, 175, 256), 760);
    const axis = buildScenarioAxis([outlier, scenario(100, 60, 140, 200)]);
    expect(placeOnScenarioAxis(outlier, axis)?.clippedLeft).toBe(true);
    expect(placeOnScenarioAxis(scenario(100, 60, 140, 200), axis)?.bull).toBeGreaterThan(70);
  });

  it("returns null when scenarios are out of order", () => {
    const row = scenario(100, 150, 140, 200);
    expect(placeOnScenarioAxis(row, buildScenarioAxis([row]))).toBeNull();
  });
});
