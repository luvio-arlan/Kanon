import { z } from "zod";

export const RiskContributionRowSchema = z.object({
  ticker: z.string().min(1),
  weightPct: z.number().finite(),
  standaloneVolPct: z.number().finite().nullable(),
  mcrPct: z.number().finite().nullable(),
  pcrPct: z.number().finite().nullable(),
  betaVsSpy: z.number().finite().nullable(),
});
export type RiskContributionRow = z.infer<typeof RiskContributionRowSchema>;

export const CorrelationClusterSchema = z.object({
  id: z.string().min(1),
  tickers: z.array(z.string().min(1)),
  combinedWeightPct: z.number().finite(),
  avgIntraCorr: z.number().finite(),
  exceedsCap: z.boolean(),
});
export type CorrelationCluster = z.infer<typeof CorrelationClusterSchema>;

const riskMetrics = {
  windowDays: z.number().int().min(0),
  annualizedVolPct: z.number().finite().nullable(),
  portfolioBeta: z.number().finite().nullable(),
  diversificationRatio: z.number().finite().nullable(),
  effectiveNumHoldings: z.number().finite().nullable(),
  effectiveNumBets: z.number().finite().nullable(),
  shrinkageIntensity: z.number().finite().nullable(),
  contributions: z.array(RiskContributionRowSchema),
  clusters: z.array(CorrelationClusterSchema),
};

export const RiskBreakdownBlockSchema = z.object({
  ...riskMetrics,
  status: z.enum(["ready", "unavailable"]),
  currency: z.string().nullable(),
  unavailableReason: z.string().nullable(),
  missingFxCurrencies: z.array(z.string()),
});
export type RiskBreakdownBlock = z.infer<typeof RiskBreakdownBlockSchema>;

export const PortfolioRiskResponseSchema = z.object({
  ...riskMetrics,
  accountId: z.string().nullable().default(null),
  status: z.enum([
    "ready",
    "insufficient_history",
    "insufficient_coverage",
    "empty",
    "currency_unconfirmed",
  ]),
  basis: z.enum(["ledger_daily_cov", "insufficient_history", "empty"]),
  cashWeightPct: z.number().finite().nullable().default(null),
  clusterCapPct: z.number().positive(),
  baseCurrency: z.string().nullable().default(null),
  navCoveragePct: z.number().finite().min(0).max(100).nullable().default(null),
  localSecurityRisk: RiskBreakdownBlockSchema,
  baseCurrencyRisk: RiskBreakdownBlockSchema,
  missingTickers: z.array(z.string()),
  /** Holdings excluded because no ECB rate converts them into the account base currency (V0-3). */
  fxMissingTickers: z.array(z.string()).default([]),
});
export type PortfolioRiskResponse = z.infer<typeof PortfolioRiskResponseSchema>;
