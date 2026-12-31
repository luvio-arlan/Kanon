import { expect, it } from "vitest";
import { getStaticSampleDossier, valuationEps } from "../../index";

const sample = getStaticSampleDossier("nvda")?.secSnapshot;
if (!sample?.annuals[0]) throw new Error("sample");
const row = sample.annuals[0];
function data(year: number, usd: number, local: number) {
  return {
    ...row,
    fiscalYear: `FY${year}`,
    dilutedEps: usd,
    nativeValues: {
      revenue: 1,
      netIncome: 1,
      freeCashFlow: 1,
      dilutedEps: local,
      dilutedShares: 1,
    },
  };
}
const annuals = [data(2024, 1.02, 2), data(2025, 1.52, 3)];
const hk = { reportingCurrency: "HKD", annuals };
it("uses the USD value per ADR and exact local EPS per ordinary share for its own listing", () => {
  expect(valuationEps("BABA", hk)).toMatchObject({
    currency: "USD",
    value: 1.52,
    epsCagrPct: 49,
    fiscalYear: "FY2025",
  });
  expect(valuationEps("9988.HK", hk)).toMatchObject({
    currency: "HKD",
    value: 3,
    epsCagrPct: 50,
    fiscalYear: "FY2025",
  });
});
it("refuses unavailable or mismatched native EPS, instead of reverse engineering rounded USD values", () => {
  for (const source of [
    { reportingCurrency: "CNY", annuals },
    { ...hk, annuals: [row] },
  ]) {
    expect(valuationEps("9988.HK", source)).toMatchObject({
      value: null,
      epsCagrPct: null,
      reason: expect.stringContaining("HKD"),
    });
  }
});
it("never recycles an older positive year when recent earnings are missing or non-positive", () => {
  for (const dilutedEps of [null, -0.1, 0])
    expect(
      valuationEps("NVDA", { annuals: [row, { ...row, dilutedEps, fiscalYear: "FY2027" }] }),
    ).toMatchObject({ value: null, fiscalYear: "FY2027", epsCagrPct: null });
});
