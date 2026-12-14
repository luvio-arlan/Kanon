import { describe, expect, it } from "vitest";
import { calculateEquityBridge, calculateTsmOptionDilution } from "./equity-bridge";
import { calculateMultiStageFcffDcf } from "./fcff-dcf";
import { evaluateValueAtCapYears, solveMauboussinImpliedCap } from "./reverse-dcf-cap";
import { extractHonestSecBase } from "./sec-model-base";
import { calculateWacc } from "./wacc";

it("distinguishes reported zero debt from missing balance sheet inputs", () => {
  const annual = {
    fiscalYear: "2025",
    revenue: 2e9,
    dilutedShares: 1e8,
    cashAndEquiv: 1e9,
    totalDebt: 0,
    grossProfit: null,
    grossMarginPct: null,
    netIncome: null,
    operatingCashFlow: null,
    capex: null,
    freeCashFlow: null,
    dilutedEps: null,
  };
  expect(extractHonestSecBase([annual])).toMatchObject({
    balanceSheetComplete: true,
    cashB: 1,
    debtB: 0,
  });
  expect(extractHonestSecBase([{ ...annual, totalDebt: null }])).toMatchObject({
    balanceSheetComplete: false,
    debtB: null,
  });
  expect(extractHonestSecBase([{ ...annual, cashAndEquiv: undefined }])).toMatchObject({
    balanceSheetComplete: false,
    cashB: null,
  });
});

describe("Institutional DCF, WACC, Equity Bridge & Mauboussin CAP (W2.1-W2.2)", () => {
  it("computes Damodaran-standard market-value-weighted WACC", () => {
    const res = calculateWacc({
      riskFreeRatePct: 4.25,
      equityRiskPremiumPct: 5.0,
      beta: 1.15,
      preTaxCostOfDebtPct: 5.5,
      marginalTaxRatePct: 21,
      marketCapB: 800,
      totalDebtB: 150,
      leaseDebtB: 50,
    });
    expect(res.costOfEquityPct).toBe(10);
    expect(res.afterTaxCostOfDebtPct).toBeCloseTo(4.35, 2);
    expect(res.equityWeightPct).toBe(80);
    expect(res.debtWeightPct).toBe(20);
    expect(res.waccPct).toBeCloseTo(8.87, 2);
  });

  it("applies Treasury Stock Method (TSM) dilution and full EV->Equity claims bridge", () => {
    const tsm = calculateTsmOptionDilution(
      [
        { sharesM: 20, strikePrice: 50 },
        { sharesM: 10, strikePrice: 120 },
      ],
      100,
    );
    expect(tsm).toBe(10);

    const bridge = calculateEquityBridge({
      enterpriseValueB: 120,
      cashAndStInvestmentsB: 15,
      totalDebtB: 20,
      operatingLeaseLiabilitiesB: 3,
      preferredStockB: 1,
      minorityInterestB: 1,
      basicSharesM: 980,
      optionGrants: [{ sharesM: 20, strikePrice: 50 }],
      rsuSharesM: 10,
      assumedSharePrice: 100,
    });
    expect(bridge.equityValueB).toBe(110);
    expect(bridge.dilutedSharesM).toBe(1000);
    expect(bridge.fairValuePerShare).toBe(110);
  });

  it("computes 3-stage value-driver FCFF DCF and enforces WACC > g_terminal", () => {
    const res = calculateMultiStageFcffDcf({
      baseRevenueB: 100,
      highGrowthYears: 5,
      fadeYears: 5,
      initialRevenueGrowthPct: 14,
      terminalGrowthPct: 3,
      initialEbitMarginPct: 28,
      terminalEbitMarginPct: 30,
      effectiveTaxRatePct: 21,
      salesToCapitalRatio: 2.0,
      terminalRonicPct: 18,
      waccPct: 9,
      cashAndStInvestmentsB: 30,
      totalDebtB: 20,
      basicSharesM: 1000,
      assumedSharePrice: 400,
    });
    expect(res.schedule).toHaveLength(10);
    expect(res.terminalReinvestmentRatePct).toBeCloseTo(16.7, 1);
    expect(res.enterpriseValueB).toBeGreaterThan(res.pvExplicitFcffB);
    expect(res.fairValuePerShare).toBeGreaterThan(300);

    expect(() =>
      calculateMultiStageFcffDcf({
        baseRevenueB: 100,
        highGrowthYears: 3,
        fadeYears: 2,
        initialRevenueGrowthPct: 10,
        terminalGrowthPct: 9,
        initialEbitMarginPct: 20,
        terminalEbitMarginPct: 20,
        effectiveTaxRatePct: 21,
        salesToCapitalRatio: 2,
        terminalRonicPct: 15,
        waccPct: 9,
        cashAndStInvestmentsB: 10,
        totalDebtB: 5,
        basicSharesM: 100,
        assumedSharePrice: 100,
      }),
    ).toThrow(/WACC/);

    expect(() =>
      calculateMultiStageFcffDcf({
        baseRevenueB: 100,
        highGrowthYears: 3,
        fadeYears: 2,
        initialRevenueGrowthPct: 10,
        terminalGrowthPct: 5,
        riskFreeRatePct: 4.25,
        initialEbitMarginPct: 20,
        terminalEbitMarginPct: 20,
        effectiveTaxRatePct: 21,
        salesToCapitalRatio: 2,
        terminalRonicPct: 15,
        waccPct: 9,
        cashAndStInvestmentsB: 10,
        totalDebtB: 5,
        basicSharesM: 100,
        assumedSharePrice: 100,
      }),
    ).toThrow(/无风险利率/);

    const destroying = calculateMultiStageFcffDcf({
      baseRevenueB: 100,
      highGrowthYears: 5,
      fadeYears: 5,
      initialRevenueGrowthPct: 10,
      terminalGrowthPct: 3,
      initialEbitMarginPct: 20,
      terminalEbitMarginPct: 20,
      effectiveTaxRatePct: 21,
      salesToCapitalRatio: 2,
      terminalRonicPct: 5,
      waccPct: 9,
      cashAndStInvestmentsB: 10,
      totalDebtB: 5,
      basicSharesM: 1000,
      assumedSharePrice: 100,
    });
    expect(destroying.valueDestroyingGrowth).toBe(true);
    expect(destroying.terminalReinvestmentRatePct).toBeCloseTo(60, 1);
  });

  it("values incremental investment at its cost when RONIC equals WACC", () => {
    for (const years of [0, 1, 2.5, 10]) {
      expect(evaluateValueAtCapYears(10, 0.05, 0.1, 0.1, years)).toBeCloseTo(100, 8);
    }
  });

  it("prices growth from the spread on new investment, including fractional years", () => {
    expect(evaluateValueAtCapYears(10, 0.1, 0.2, 0.1, 1)).toBeCloseTo(105, 8);
    expect(evaluateValueAtCapYears(10, 0.1, 0.2, 0.1, 2.5)).toBeCloseTo(112.5, 8);
    expect(
      solveMauboussinImpliedCap({
        currentValue: 112.5,
        baseNopat: 10,
        growthRatePct: 10,
        ronicPct: 20,
        waccPct: 10,
      }).impliedCapYears,
    ).toBe(2.5);
  });

  it("recovers exact Mauboussin Competitive Advantage Period (CAP) years via bisection", () => {
    const targetEv = evaluateValueAtCapYears(10, 0.15, 0.3, 0.09, 8.5);
    const solved = solveMauboussinImpliedCap({
      currentValue: targetEv,
      baseNopat: 10,
      growthRatePct: 15,
      ronicPct: 30,
      waccPct: 9,
    });
    expect(solved.impliedCapYears).toBeCloseTo(8.5, 1);
    expect(solved.pvOfGrowthOptions).toBeGreaterThan(0);
    expect(solved.exceedsMaxCap).toBe(false);
  });
});
