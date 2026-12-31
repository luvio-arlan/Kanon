import { z } from "zod";
import { SecAnnualFinancialSchema, SecSourceKindSchema } from "./sec-annual";

export * from "./sec-annual";

import { HypothesisStatusSchema } from "./thesis";
import {
  LinkedOperatingDriversSchema,
  SecInsiderSummarySchema,
  SotpSegmentSchema,
} from "./v7-research-os";

export const PortfolioRoleSchema = z.enum(["watchlist", "core", "starter", "exited"]);
export type PortfolioRole = z.infer<typeof PortfolioRoleSchema>;

export const ValuationModelModeSchema = z.enum(["pe", "ev_fcf", "ev_ebit", "sotp"]);
export type ValuationModelMode = z.infer<typeof ValuationModelModeSchema>;

export const ValuationDriverInputsSchema = z.object({
  currentRevenueB: z.number().finite().positive().optional(),
  revenueCagrPct: z.number().finite().min(-30).max(100).optional(),
  targetNetMarginPct: z.number().finite().min(-50).max(80).optional(),
  dilutedSharesM: z.number().finite().positive().optional(),
  annualShareChangePct: z.number().finite().min(-15).max(15).optional(),
  dividendYieldPct: z.number().finite().min(0).max(15).optional(),
  hurdleRatePct: z.number().finite().min(5).max(30).optional(),
  terminalMultiple: z.number().finite().min(5).max(50).optional(),
  ronicPct: z.number().finite().min(5).max(120).optional(),
  ownerFcfMultipleBase: z.number().finite().min(5).max(60).optional(),
  baseOwnerFcfB: z.number().finite().positive().optional(),
  cashB: z.number().finite().nonnegative().optional(),
  totalDebtB: z.number().finite().nonnegative().optional(),
  linkedDrivers: LinkedOperatingDriversSchema.optional(),
  sotpSegments: z.array(SotpSegmentSchema).max(8).optional(),
  sotpHoldingDiscountPct: z.number().finite().min(0).max(40).optional(),
});
export type ValuationDriverInputs = z.infer<typeof ValuationDriverInputsSchema>;

export const SecQuarterlyFinancialSchema = z.object({
  periodLabel: z.string().min(1),
  operatingCashFlow: z.number().nullable().optional(),
  capex: z.number().nullable().optional(),
  derivedMetrics: z.array(z.string()).optional(),
  endDate: z.string().min(1),
  revenue: z.number().nullable(),
  grossProfit: z.number().nullable(),
  grossMarginPct: z.number().nullable(),
  operatingIncome: z.number().nullable(),
  netIncome: z.number().nullable(),
  freeCashFlow: z.number().nullable(),
  dilutedEps: z.number().nullable(),
  revenueYoYPct: z.number().nullable(),
  grossMarginYoYBps: z.number().nullable(),
});
export type SecQuarterlyFinancial = z.infer<typeof SecQuarterlyFinancialSchema>;

export const RevisionSnapshotSchema = z.object({
  bearProb: z.number().finite().min(0).max(1).optional(),
  baseProb: z.number().finite().min(0).max(1).optional(),
  bullProb: z.number().finite().min(0).max(1).optional(),
  preMortem: z.string().optional(),
  variantPerception: z.string().optional(),
  currentPrice: z.number(),
  bearTarget: z.number(),
  baseTarget: z.number(),
  bullTarget: z.number(),
  baseEps: z.number(),
  basePe: z.number(),
  riskRewardRatio: z.number().nullable(),
  readinessScore: z.number().int(),
  hypotheses: z.array(
    z.object({
      title: z.string(),
      status: HypothesisStatusSchema,
      threshold: z.string(),
    }),
  ),
});
export type RevisionSnapshot = z.infer<typeof RevisionSnapshotSchema>;

export const HypothesisVerdictItemSchema = z.object({
  hypothesisId: z.string().min(1),
  title: z.string().min(1),
  verdict: z.enum(["strengthened", "unchanged", "weakened"]),
  evidence: z.string().min(1),
});
export type HypothesisVerdictItem = z.infer<typeof HypothesisVerdictItemSchema>;

export const QuarterlyReviewSchema = z.object({
  id: z.string().min(1),
  thesisId: z.string().min(1),
  quarterLabel: z.string().min(2).max(30),
  summary: z.string().min(6),
  hypothesisVerdicts: z.array(HypothesisVerdictItemSchema).min(1),
  priceAtReview: z.number().finite().positive(),
  baseTargetAtReview: z.number().finite().positive().nullable(),
  createdAt: z.string().min(1),
});
export type QuarterlyReview = z.infer<typeof QuarterlyReviewSchema>;

export const CreateQuarterlyReviewSchema = z.object({
  quarterLabel: z.string().trim().min(2).max(30),
  summary: z.string().trim().min(6),
  hypothesisVerdicts: z.array(HypothesisVerdictItemSchema).min(1),
  applyStatusUpdates: z.boolean().default(true),
});
export type CreateQuarterlyReviewInput = z.infer<typeof CreateQuarterlyReviewSchema>;

export const InboundCrossCheckSchema = z.object({
  id: z.string().min(1),
  sourceThesisId: z.string().min(1),
  sourceTicker: z.string().min(1),
  sourceCompanyName: z.string().min(1),
  peerRole: z.enum(["upstream", "downstream", "competitor", "primary"]),
  topic: z.string().min(1),
  sourceAnchor: z.string().min(1),
  statement: z.string().min(1),
  alignment: z.enum(["aligned", "divergent", "pending"]),
  takeaway: z.string().min(1),
});
export type InboundCrossCheck = z.infer<typeof InboundCrossCheckSchema>;

function isSafeSecDocumentUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return parsed.protocol === "https:" && (host === "www.sec.gov" || host === "sec.gov");
  } catch (err) {
    void err;
    return false;
  }
}

export const SecFilingItemSchema = z.object({
  form: z.string().min(1).max(20),
  filingDate: z.string().min(1).max(32),
  reportDate: z.string().max(32),
  accessionNumber: z.string().min(1).max(40),
  documentUrl: z
    .string()
    .url()
    .refine(isSafeSecDocumentUrl, "SEC 原文链接必须指向 https://www.sec.gov"),
  description: z.string().max(300),
  items: z.array(z.string().max(16)).max(32).optional(),
});
export type SecFilingItem = z.infer<typeof SecFilingItemSchema>;

export const SecFinancialFactSchema = z.object({
  metric: z.string().min(1),
  label: z.string().min(1),
  valueFormatted: z.string().min(1),
  period: z.string().min(1),
  sourceTag: z.string().min(1),
});
export type SecFinancialFact = z.infer<typeof SecFinancialFactSchema>;

export const SecSourceSchema = z.object({
  source: SecSourceKindSchema,
  reportingCurrency: z.string().min(2).max(8).optional(),
  fxToUsd: z.number().finite().positive().optional(),
  adrRatio: z.number().finite().positive().optional(),
  fetchedAt: z.string().min(1),
});

export const SecSnapshotSchema = SecSourceSchema.extend({
  quarterlySource: SecSourceSchema.optional(),
  ticker: z.string().min(1),
  cik: z.string().min(1),
  entityName: z.string().min(1),
  sicCode: z.string().max(12).optional(),
  filings: z.array(SecFilingItemSchema),
  facts: z.array(SecFinancialFactSchema),
  annuals: z.array(SecAnnualFinancialSchema).default([]),
  quarterlies: z.array(SecQuarterlyFinancialSchema).default([]),
  insiderSummary: SecInsiderSummarySchema.nullable().optional(),
});
export type SecSnapshot = z.infer<typeof SecSnapshotSchema>;
