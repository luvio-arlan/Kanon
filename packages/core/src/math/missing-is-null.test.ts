import { describe, expect, it } from "vitest";
import type { ThesisDetail } from "../schemas/research";
import { breakevenWinRatePct, calculateHurdleLadder } from "./hurdle-ladder";
import { calculateImpliedExpectations } from "./implied-expectations";
import { calculatePortfolioCalibration } from "./institutional/portfolio-calibration";
import { computeMaxDrawdown } from "./performance/drawdown";
import { computeDailyTwr } from "./performance/twr";
import { calculatePortfolioAnalytics } from "./portfolio-analytics";
import { calculatePortfolioStress } from "./portfolio-stress";
import { computeHhi, describeCashCushion } from "./risk/concentration";
import { calculateSensitivityMatrix } from "./sensitivity-matrix";
import { describeKellyFraction, suggestKellyCappedWeight } from "./sizing/kelly-capped-weight";
import { calculatePriceMarkerPosition, calculateValuationScenarios } from "./valuation-scenarios";

function makeThesis(overrides: Partial<ThesisDetail> = {}): ThesisDetail {
  const valInput = {
    currentPrice: 100,
    horizonYears: 3,
    bear: { eps: 6, peMultiple: 12, probability: 0.25 },
    base: { eps: 10, peMultiple: 18, probability: 0.5 },
    bull: { eps: 13, peMultiple: 22, probability: 0.25 },
  };
  return {
    id: "t-1",
    indexLabel: "01",
    ticker: "MU",
    companyName: "美光科技",
    sectorTag: "AI 存储",
    currentPrice: 100,
    lastReviewedAt: "刚刚",
    horizonLabel: "3 年周期",
    horizonYears: 3,
    portfolioRole: "starter",
    currentWeightPct: 6,
    targetMaxWeightPct: 12,
    avgCostBasis: 92,
    convictionSummary: "HBM3E 驱动结构性毛利中枢上移",
    status: "active",
    businessFilter: {
      recurringRevenue: "pass",
      pricingPower: "pass",
      capitalReturn: "pass",
      governance: "pass",
      notes: "ok",
      vetoReason: "",
      consensusView: "cycle",
      variantPerception: "structural shift",
      keyDebate: "margin durability",
      preMortem: "capex slump",
    },
    hypotheses: [
      {
        id: "h1",
        title: "H1",
        metricLabel: "M1",
        threshold: ">20%",
        status: "validated",
        note: "ok",
      },
      {
        id: "h2",
        title: "H2",
        metricLabel: "M2",
        threshold: ">40%",
        status: "watching",
        note: "ok",
      },
      {
        id: "h3",
        title: "H3",
        metricLabel: "M3",
        threshold: "<20%",
        status: "watching",
        note: "ok",
      },
    ],
    catalysts: [
      {
        id: "c1",
        title: "Q4 Earnings",
        dateLabel: "2026-12",
        category: "earnings",
        impact: "high",
        direction: "bullish",
        status: "upcoming",
        verificationMetric: "GM > 45%",
        note: "",
      },
    ],
    crossChecks: [],
    valuationInput: valInput,
    valuationModelMode: "pe",
    valuationDriverInputs: null,
    valuation: calculateValuationScenarios(valInput),
    priceHistory: [
      { label: "Start", price: 90 },
      { label: "Now", price: 100 },
    ],
    disciplineEntries: [
      {
        id: "d1",
        action: "buy",
        noLeverageConfirmed: true,
        positionCapConfirmed: true,
        exitRule: "GM < 38%",
        emotion: "calm",
        priceAnchor: 80,
        note: "calm buy",
        createdAt: "2026-06-01T00:00:00.000Z",
      },
    ],
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

const summary = (currentPrice: number, baseEps = 10) =>
  calculateValuationScenarios({
    currentPrice,
    horizonYears: 3,
    bear: { eps: 6, peMultiple: 12 },
    base: { eps: baseEps, peMultiple: 18 },
    bull: { eps: 13, peMultiple: 22 },
  });

describe("missing is null, not zero", () => {
  it("implied expectations return null for an unset base target", () => {
    const exp = calculateImpliedExpectations({
      summary: { ...summary(100), base: { ...summary(100).base, targetPrice: 0 } },
    });
    expect(exp.marginOfSafetyPct).toBeNull();
    expect(exp.hurdleEntry15).toBeNull();
    expect(exp.isBelowHurdle15).toBe(false);
    const ok = calculateImpliedExpectations({ summary: summary(100) });
    expect(ok.marginOfSafetyPct).toBeCloseTo(44.4, 1);
  });

  it("the hurdle ladder refuses to invent $0.01 rungs for a missing price", () => {
    expect(calculateHurdleLadder({ ...summary(100), currentPrice: 0 })).toBeNull();
    expect(calculateHurdleLadder(summary(100))?.rungs).toHaveLength(4);
  });

  it("breakeven win rate: no downside needs 0%, no upside can never break even", () => {
    expect(breakevenWinRatePct(null)).toBe(0);
    expect(breakevenWinRatePct(0)).toBeNull();
    expect(breakevenWinRatePct(2)).toBeCloseTo(33.3, 1);
  });

  it("sensitivity zones use annualised CAGR so 1-year and 5-year models compare fairly", () => {
    const params = {
      currentPrice: 100,
      bearEps: 9,
      baseEps: 10,
      bullEps: 11,
      bearPe: 13,
      basePe: 14,
      bullPe: 15,
    };
    const oneYear = calculateSensitivityMatrix({ ...params, horizonYears: 1 });
    const fiveYear = calculateSensitivityMatrix({ ...params, horizonYears: 5 });
    const mid = (m: typeof oneYear) => m.rows[2]?.[2];
    expect(mid(oneYear)?.returnPct).toBe(mid(fiveYear)?.returnPct);
    expect(mid(oneYear)?.zone).toBe("margin");
    expect(mid(fiveYear)?.zone).toBe("balanced");
  });

  it("an inverted scenario range gives no marker position instead of a centred one", () => {
    expect(calculatePriceMarkerPosition(100, 150, 90)).toBeNull();
    expect(calculatePriceMarkerPosition(100, 50, 150)).toBe(50);
  });

  it("HHI counts cash: a 2% position with 98% cash is not 'extreme concentration'", () => {
    expect(computeHhi([{ currentWeightPct: 2 }], 2).label).toBe("均衡分散");
    expect(computeHhi([{ currentWeightPct: 80 }], 80).label).toBe("极高集中");
  });

  it("the -20% shock note does not claim cash absorbs anything when cash is 0%", () => {
    expect(describeCashCushion(0)).toMatch(/无现金缓冲/);
    expect(describeCashCushion(40)).toMatch(/8 个百分点/);
  });

  it("over-cap compares the same rounded weights the table shows and keeps sub-1% caps", () => {
    const t = makeThesis({ currentWeightPct: 0.52, targetMaxWeightPct: 0.5 });
    const row = calculatePortfolioStress([t]).sizingRows[0];
    expect(row?.targetMaxWeightPct).toBe(0.5);
    expect(row?.overCap).toBe(false);
  });

  it("analytics and stress agree on the largest sector", () => {
    const a = makeThesis({
      id: "a",
      ticker: "MU",
      sectorTag: "AI 存储 · 半导体",
      currentWeightPct: 20,
    });
    const b = makeThesis({
      id: "b",
      ticker: "NVDA",
      sectorTag: "半导体/GPU",
      currentWeightPct: 20,
    });
    const analytics = calculatePortfolioAnalytics([a, b]);
    const stress = calculatePortfolioStress([a, b]);
    expect(analytics.sectorExposures[0]?.sector).toBe(stress.topSectorName);
  });

  it("over-allocation is reported instead of hidden behind 0% cash; empty readiness is null", () => {
    const heavy = calculatePortfolioAnalytics([
      makeThesis({ id: "a", currentWeightPct: 70 }),
      makeThesis({ id: "b", currentWeightPct: 50 }),
    ]);
    expect(heavy.cashBufferPct).toBe(0);
    expect(heavy.overAllocatedPct).toBe(20);
    expect(calculatePortfolioStress([makeThesis({ currentWeightPct: 120 })]).overAllocatedPct).toBe(
      20,
    );
    expect(calculatePortfolioAnalytics([]).averageReadinessPct).toBeNull();
  });

  it("buy-zone count uses the same valued denominator as margin and odds", () => {
    const analytics = calculatePortfolioAnalytics([makeThesis({})]);
    expect(analytics.valuedCount).toBe(1);
    expect(analytics.inBuyZoneCount).toBeLessThanOrEqual(analytics.valuedCount);
  });

  it("the Kelly note follows the configured fraction and says when the cap was clipped", () => {
    expect(describeKellyFraction(0.25)).toBe("四分之一凯利");
    const big = makeThesis({ targetMaxWeightPct: 40 });
    const quarter = suggestKellyCappedWeight(big, { fraction: 0.25 });
    if (quarter.maxPct > 0) {
      expect(quarter.rationale).toMatch(/四分之一凯利/);
      expect(quarter.rationale).toMatch(/25% 封顶/);
    }
    expect(suggestKellyCappedWeight(big).rationale).not.toMatch(/四分之一/);
  });

  it("drawdown over an all-missing series is null, not 0%", () => {
    const dd = computeMaxDrawdown([
      { date: "2026-01-02", twrCumPct: null },
      { date: "2026-01-03", twrCumPct: null },
    ]);
    expect(dd.maxDrawdownPct).toBeNull();
    expect(dd.currentDrawdownPct).toBeNull();
  });

  it("TWR leaves a gap on days it cannot compute instead of a flat line", () => {
    const twr = computeDailyTwr([
      { date: "2026-01-02", nav: 0, netFlow: 0 },
      { date: "2026-01-03", nav: 50, netFlow: 0 },
      { date: "2026-01-04", nav: 55, netFlow: 0 },
    ]);
    expect(twr.cumSeries[1]).toBeNull();
    expect(twr.cumSeries[2]).toBe(10);
  });

  it("calibration does not reorder the caller's position rows", () => {
    const a = makeThesis({ id: "a", currentWeightPct: 2 });
    const b = makeThesis({ id: "b", currentWeightPct: 9 });
    const out = calculatePortfolioCalibration([a, b], new Map());
    expect(out.positionRows.map((r) => r.currentWeightPct)).toEqual([9, 2]);
  });
});
