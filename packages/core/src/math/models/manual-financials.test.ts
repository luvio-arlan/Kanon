import { expect, it } from "vitest";
import { UpsertManualSecSnapshotSchema } from "../../schemas/v4-extensions";
import { mergeAnnualRows } from "../periods/intake-financials";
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
it("does not invent native EPS or shares when adopting an unrelated metric into a legacy ADR", () => {
  const [changed] = mergeAnnualRows([row], row.fiscalYear, "revenue", 90e9, 0.128, 4, false, "HKD");
  if (!changed) throw new Error("row");
  expect(changed.nativeValues?.revenue).toBe(90e9);
  expect(changed.nativeValues?.dilutedEps).toBeUndefined();
  expect(changed.nativeValues?.dilutedShares).toBeUndefined();
  expect(changed.dilutedEps).toEqual(-1.25);
  expect(extractManualNativeRow(changed, "HKD", 4)).toMatchObject({
    status: "legacy_converted_review_required",
    values: { revenue: 90e9 },
  });
  expect(extractManualNativeRow(row, "USD", 4).values?.dilutedEps).toBeUndefined();
  const [exact] = mergeAnnualRows([row], row.fiscalYear, "revenue", 90e9, 1, 1, false, "USD");
  expect(exact?.nativeValues?.dilutedEps).toBe(-1.25);
});

it("rejects contradictory native FX, silently defaulting a foreign FX, and duplicate manual years", () => {
  const input = { entityName: "USD", annuals: [row], valueBasis: "native" };
  for (const invalid of [
    { ...input, reportingCurrency: "USD", fxToUsd: 0.128 },
    { ...input, reportingCurrency: "HKD" },
    { ...input, annuals: [row, { ...row, fiscalYear: "2025" }] },
    { ...input, annuals: [row, { ...row, fiscalYear: "fy25" }] },
  ])
    expect(UpsertManualSecSnapshotSchema.safeParse(invalid).success).toBe(false);
  expect(UpsertManualSecSnapshotSchema.parse(input).fxToUsd).toBe(1);
});
