import { expect, it } from "vitest";
import { UpsertManualSecSnapshotSchema } from "../../schemas/v4-extensions";
import { extractManualNativeRow, normalizeManualAnnualsForStorage } from "./manual-financials";

const row = {
  fiscalYear: "FY2025",
  revenue: 100e9,
  grossProfit: null,
  grossMarginPct: 52.5,
  netIncome: 0,
  freeCashFlow: null,
  operatingCashFlow: null,
  capex: null,
  dilutedEps: -1.25,
  dilutedShares: 9.3e9,
};
const legacy = UpsertManualSecSnapshotSchema.parse({
  entityName: "HK",
  annuals: [row],
  reportingCurrency: "HKD",
  fxToUsd: 0.128,
});

it("derives USD once while preserving exact native facts and cash-flow gaps", () => {
  const [stored] = normalizeManualAnnualsForStorage({ ...legacy, valueBasis: "native" });
  expect(stored).toEqual({
    ...row,
    revenue: 12.8e9,
    grossProfit: 6.72e9,
    dilutedEps: -0.16,
    nativeValues: {
      revenue: 100e9,
      netIncome: 0,
      freeCashFlow: null,
      dilutedEps: -1.25,
      dilutedShares: 9.3e9,
    },
  });
});

it("keeps old USD-basis payloads unchanged without reconstructing HKD", () => {
  expect(normalizeManualAnnualsForStorage(legacy)).toEqual([row]);
  expect(extractManualNativeRow(row, "HKD")).toEqual({
    status: "legacy_converted_review_required",
    values: null,
  });
  expect(extractManualNativeRow(row, "USD").values?.dilutedEps).toBe(-1.25);
});

it("retains zero EPS, converts OCF/CapEx & ADR shares, and rejects nonpositive shares", () => {
  const annuals = [
    {
      ...row,
      revenue: null,
      netIncome: -100,
      freeCashFlow: -50,
      dilutedEps: 0,
      operatingCashFlow: 10,
      capex: 60,
      dilutedShares: 0,
    },
    { ...row, fiscalYear: "FY2026", dilutedShares: 10e9 },
  ];
  const [loss, adr] = normalizeManualAnnualsForStorage({
    ...legacy,
    annuals,
    valueBasis: "native",
    adrRatio: 5,
  });
  expect(loss).toMatchObject({
    revenue: null,
    grossProfit: null,
    netIncome: -12.8,
    freeCashFlow: -6.4,
    dilutedEps: 0,
    operatingCashFlow: 1.28,
    capex: 7.68,
    dilutedShares: null,
  });
  expect(adr).toMatchObject({
    dilutedShares: 2e9,
    nativeValues: { dilutedShares: 10e9 },
  });
});
