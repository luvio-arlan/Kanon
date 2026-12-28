import { describe, expect, it } from "vitest";
import { createMemoryKanonDb } from "../db/client";
import { getSecSnapshot } from "../db/repositories/discipline-mutations";
import { listTheses } from "../db/repositories/thesis-queries";
import {
  calculateImpliedExpectations,
  describeValuationGap,
  matchProbabilityPreset,
  PROBABILITY_PRESETS,
} from "./implied-expectations";
import { calculatePortfolioAnalytics } from "./portfolio-analytics";
import { analyzeSecQuality } from "./sec-analytics";
import { analyzeSecForensics } from "./sec-forensics";
import { suggestKellyCappedWeight } from "./sizing/kelly-capped-weight";
import { calculateValuationScenarios } from "./valuation-scenarios";

describe("Institutional Analytics Engines (Expectations, SEC Quality, Portfolio)", () => {
  it("computes margin of safety, hurdle buy prices, and implied market EPS CAGR", () => {
    const summary = calculateValuationScenarios({
      currentPrice: 108,
      horizonYears: 3,
      bear: { eps: 7.5, peMultiple: 12 },
      base: { eps: 12.5, peMultiple: 14 },
      bull: { eps: 16, peMultiple: 16 },
    });
    const exp = calculateImpliedExpectations({ summary, trailingEps: 7.59 });

    expect(exp.marginOfSafetyPct).toBe(38.3);
    expect(exp.hurdleEntry15).toBe(115.07);
    expect(exp.hurdleEntry20).toBe(101.27);
    expect(exp.isBelowHurdle15).toBe(true);
    expect(exp.impliedEpsAtBasePe).toBe(7.71);
    expect(exp.impliedEpsCagrPct).toBe(0.5);
    expect(exp.baseEpsCagrPct).toBe(18.1);
    expect(exp.expectationsGapPct).toBe(17.6);
    expect(matchProbabilityPreset(0.25, 0.5, 0.25)).toBe("balanced");
    expect(PROBABILITY_PRESETS).toHaveLength(3);
  });

  it("reports a price above the neutral target as a premium, never a negative margin", () => {
    const summary = calculateValuationScenarios({
      currentPrice: 739.65,
      horizonYears: 3,
      bear: { eps: 7, peMultiple: 14 },
      base: { eps: 12.5, peMultiple: 14 },
      bull: { eps: 16, peMultiple: 16 },
    });
    const exp = calculateImpliedExpectations({ summary });
    const gap = describeValuationGap(exp.marginOfSafetyPct);
    expect(gap?.kind).toBe("premium");
    expect(gap?.magnitudePct).toBeCloseTo((739.65 / 175 - 1) * 100, 0);
    expect(describeValuationGap(38.3)).toEqual({
      kind: "margin",
      label: "安全边际",
      magnitudePct: 38.3,
    });
    expect(describeValuationGap(-322.7)).toEqual({
      kind: "premium",
      label: "溢价",
      magnitudePct: 322.7,
    });
    expect(describeValuationGap(0)?.kind).toBe("margin");
    expect(describeValuationGap(null)).toBeNull();
  });

  it("keeps EPS history separate from sales and rejects incomparable periods", () => {
    const first = {
      fiscalYear: "FY2022",
      revenue: 100,
      grossProfit: 40,
      grossMarginPct: 40,
      netIncome: 10,
      operatingCashFlow: 15,
      capex: 3,
      freeCashFlow: 12,
      dilutedEps: 4,
      cashAndEquiv: 20,
    };
    const last = {
      ...first,
      fiscalYear: "FY2024",
      revenue: 144,
      dilutedEps: 1,
      grossMarginPct: null,
    };
    expect(analyzeSecQuality([first, last])).toMatchObject({
      revenueCagrPct: 20,
      epsCagrPct: -50,
      epsPeriod: "FY2022–FY2024",
      latestGrossMarginPct: null,
    });
    expect(
      analyzeSecQuality([first, { ...last, fiscalYear: "FY2023", dilutedEps: -1 }, last])
        ?.epsCagrPct,
    ).toBeNull();
    expect(analyzeSecQuality([first, first])?.revenueCagrPct).toBeNull();
    expect(analyzeSecForensics([first])).toMatchObject({ netCash: null, ownerFcf: null });
    expect(analyzeSecForensics([{ ...first, totalDebt: 0, sbc: 0 }])).toMatchObject({
      netCash: 20,
      ownerFcf: 12,
    });
  });

  it("analyzes multi-year SEC quality grades and portfolio telemetry", async () => {
    const { db, close } = await createMemoryKanonDb();
    try {
      const nvdaSec = await getSecSnapshot(db, "NVDA");
      const muSec = await getSecSnapshot(db, "MU");
      const nvdaQ = analyzeSecQuality(nvdaSec?.annuals ?? []);
      const muQ = analyzeSecQuality(muSec?.annuals ?? []);

      expect(nvdaQ?.qualityGrade).toBe("compounder");
      expect(nvdaQ?.revenueCagrPct).toBeGreaterThan(80);
      expect(nvdaQ?.fcfConversionPct).toBeGreaterThan(75);
      expect(muQ?.qualityGrade).toBe("cyclical");

      const theses = await listTheses(db);
      const portfolio = calculatePortfolioAnalytics(theses);
      expect(portfolio.activeCount).toBe(2);
      expect(portfolio.averageRiskReward).toBe(0.81);
      expect(portfolio.averageBaseCagrPct).toBeCloseTo(10.7, 0);
      expect(portfolio.averageReadinessPct).toBe(100);
      expect(portfolio.totalWeightPct).toBe(20);
      expect(portfolio.cashBufferPct).toBe(80);
      expect(portfolio.weightedBaseCagrPct).toBeCloseTo(11.8, 0);
      expect(portfolio.inBuyZoneCount).toBe(0);
      expect(portfolio.warningThesisCount).toBe(1);
      expect(portfolio.overCapTickers).toEqual([]);
      const nvda = theses.find((t) => t.ticker === "NVDA");
      expect(nvda).toBeDefined();
      if (nvda) {
        const kelly = suggestKellyCappedWeight(nvda);
        expect(kelly.maxPct).toBeGreaterThan(0);
        expect(kelly.maxPct).toBeLessThanOrEqual(nvda.targetMaxWeightPct);
      }
    } finally {
      await close();
    }
  });
});
