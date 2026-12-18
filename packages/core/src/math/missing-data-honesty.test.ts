import { describe, expect, it } from "vitest";
import { type SecAnnualFinancial, SecAnnualFinancialSchema } from "../schemas/v4-extensions";
import { calculateEquityBridge } from "./dcf/equity-bridge";
import { estimateShrunkCovariance } from "./risk/covariance";
import { analyzeSecQuality } from "./sec-analytics";
import { analyzeSecForensics } from "./sec-forensics";

const FIELDS = [
  "revenue",
  "grossProfit",
  "grossMarginPct",
  "operatingIncome",
  "rdExpense",
  "netIncome",
  "operatingCashFlow",
  "capex",
  "sbc",
  "freeCashFlow",
  "dilutedEps",
  "dilutedShares",
  "cashAndEquiv",
  "totalDebt",
  "stockholdersEquity",
  "inventory",
  "accountsReceivable",
] as const;

function annual(fiscalYear: string, values: Partial<SecAnnualFinancial>): SecAnnualFinancial {
  const blank = Object.fromEntries(FIELDS.map((k) => [k, null]));
  return SecAnnualFinancialSchema.parse({ ...blank, fiscalYear, ...values });
}

const strong = {
  revenue: 10e9,
  grossProfit: 6e9,
  grossMarginPct: 60,
  netIncome: 3e9,
  freeCashFlow: 3e9,
  capex: -0.5e9,
  dilutedShares: 1e9,
};

describe("missing data stays missing", () => {
  it("does not grade a company with an undisclosed loss year as a compounder", () => {
    const known = analyzeSecQuality([annual("FY2023", strong), annual("FY2024", strong)]);
    expect(known?.qualityGrade).toBe("compounder");
    const unknown = analyzeSecQuality([
      annual("FY2023", { ...strong, netIncome: null }),
      annual("FY2024", strong),
    ]);
    expect(unknown?.qualityGrade).not.toBe("compounder");
  });

  it("labels FCF conversion with the period it covers", () => {
    const q = analyzeSecQuality([annual("FY2023", strong), annual("FY2024", strong)]);
    expect(q?.fcfConversionPeriod).toBe("FY2023–FY2024 累计");
  });

  it("returns no share CAGR when fiscal years cannot be parsed", () => {
    const report = analyzeSecForensics([
      annual("unknown-a", { ...strong, dilutedShares: 1e9 }),
      annual("unknown-b", { ...strong, dilutedShares: 1.05e9 }),
    ]);
    expect(report?.shareChangeCagrPct).toBeNull();
    expect(report?.unavailableChecks).toContain("股本年化变动");
  });

  it("lists forensic checks that could not run", () => {
    const report = analyzeSecForensics([annual("FY2024", { revenue: 1e9 })]);
    expect(report?.unavailableChecks).toEqual(
      expect.arrayContaining(["SBC 占经营现金流", "Owner FCF"]),
    );
  });

  it("lists equity bridge claims that were not provided", () => {
    const bridge = calculateEquityBridge({
      enterpriseValueB: 100,
      cashAndStInvestmentsB: 10,
      totalDebtB: 5,
      basicSharesM: 1000,
      assumedSharePrice: 100,
      preferredStockB: 0,
    });
    expect(bridge.undisclosedItems).toContain("经营租赁负债");
    expect(bridge.undisclosedItems).not.toContain("优先股");
  });
});

describe("covariance alignment", () => {
  it("aligns series of different lengths on their most recent observations", () => {
    const shortSeries = [0.01, -0.02, 0.03, -0.01];
    const longSeries = [0.5, 0.5, ...shortSeries];
    const result = estimateShrunkCovariance([longSeries, shortSeries]);
    expect(result?.correlation[0]?.[1]).toBeGreaterThan(0.98);
  });

  it("refuses non-finite returns instead of treating them as zero", () => {
    expect(
      estimateShrunkCovariance([
        [0.01, Number.NaN, 0.02],
        [0.01, 0.02, 0.03],
      ]),
    ).toBeNull();
  });

  it("reports zero correlation for a flat series", () => {
    const result = estimateShrunkCovariance([
      [0, 0, 0, 0],
      [0.01, -0.02, 0.03, -0.01],
    ]);
    expect(result?.correlation[0]?.[1]).toBe(0);
  });
});
