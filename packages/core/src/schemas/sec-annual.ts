import { z } from "zod";
import { parseFinancialPeriod } from "../math/periods/period-label";
import { ReportingCurrencySchema } from "./v7-research-os";

export const SecSourceKindSchema = z.enum(["sec-edgar-live", "cached-seed", "manual-verified"]);
const nativeValue = z.number().finite().nullable().optional();
export const ManualNativeAnnualValuesSchema = z.object({
  revenue: nativeValue,
  netIncome: nativeValue,
  freeCashFlow: nativeValue,
  dilutedEps: nativeValue,
  dilutedShares: nativeValue,
});

export const SecAnnualFinancialSchema = z.object({
  localOnly: z.literal(true).optional(),
  nativeValues: ManualNativeAnnualValuesSchema.optional(),
  fiscalYear: z.string().min(1),
  periodEndDate: z.string().optional(),
  revenue: z.number().nullable(),
  grossProfit: z.number().nullable(),
  grossMarginPct: z.number().nullable(),
  operatingIncome: z.number().nullable().optional(),
  rdExpense: z.number().nullable().optional(),
  netIncome: z.number().nullable(),
  operatingCashFlow: z.number().nullable(),
  capex: z.number().nullable(),
  sbc: z.number().nullable().optional(),
  freeCashFlow: z.number().nullable(),
  dilutedEps: z.number().nullable(),
  dilutedShares: z.number().nullable().optional(),
  cashAndEquiv: z.number().nullable().optional(),
  totalDebt: z.number().nullable().optional(),
  stockholdersEquity: z.number().nullable().optional(),
  inventory: z.number().nullable().optional(),
  accountsReceivable: z.number().nullable().optional(),
  costOfRevenue: z.number().nullable().optional(),
  accountsPayable: z.number().nullable().optional(),
  shareRepurchases: z.number().nullable().optional(),
  dividendsPaid: z.number().nullable().optional(),
  pretaxIncome: z.number().nullable().optional(),
  incomeTaxExpense: z.number().nullable().optional(),
  operatingLeaseLiability: z.number().nullable().optional(),
  goodwill: z.number().nullable().optional(),
  totalAssets: z.number().nullable().optional(),
  currentAssets: z.number().nullable().optional(),
  currentLiabilities: z.number().nullable().optional(),
  totalLiabilities: z.number().nullable().optional(),
  retainedEarnings: z.number().nullable().optional(),
  ppeNet: z.number().nullable().optional(),
  depreciation: z.number().nullable().optional(),
  sgaExpense: z.number().nullable().optional(),
  sharesOutstanding: z.number().nullable().optional(),
});
export type SecAnnualFinancial = z.infer<typeof SecAnnualFinancialSchema>;

const manualYear = z
  .string()
  .trim()
  .min(1)
  .max(48)
  .transform((raw) => {
    const year = parseFinancialPeriod(raw);
    return year && !year.q ? year.label : raw;
  })
  .refine(
    (label) => /^FY(?:19|20|21)\d{2}(?:-[A-Z][A-Z0-9-]*)?$/.test(label),
    "请输入有效财年，如 FY2025",
  );
const manualAnnual = SecAnnualFinancialSchema.extend({ fiscalYear: manualYear });
export const UpsertManualSecSnapshotSchema = z
  .object({
    expectedSnapshot: z
      .object({ source: SecSourceKindSchema, fetchedAt: z.string().min(1).max(64) })
      .nullable()
      .optional(),
    valueBasis: z.enum(["native", "usd"]).default("usd"),
    entityName: z.string().trim().min(1).max(80),
    reportingCurrency: ReportingCurrencySchema.default("USD"),
    fxToUsd: z.number().finite().positive().max(100).optional(),
    adrRatio: z.number().finite().positive().max(100).default(1),
    annuals: z.array(manualAnnual).min(1).max(10),
  })
  .refine(
    (row) => new Set(row.annuals.map((a) => a.fiscalYear.slice(0, 6))).size === row.annuals.length,
    "同一财年只能录入一次",
  )
  .refine(
    ({ valueBasis, reportingCurrency, fxToUsd }) =>
      valueBasis !== "native" ||
      (reportingCurrency === "USD" ? (fxToUsd ?? 1) === 1 : fxToUsd !== undefined),
    "请核对原币兑美元汇率",
  )
  .transform((row) => ({ ...row, fxToUsd: row.fxToUsd ?? 1 }));
export type UpsertManualSecSnapshotInput = z.input<typeof UpsertManualSecSnapshotSchema>;
