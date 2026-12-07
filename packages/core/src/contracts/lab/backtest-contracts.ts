import { z } from "zod";
import { BacktestConfigSchema } from "./backtest-config-contracts";

/** WP5 `/api/lab/backtests` wire contracts. Config lives in `backtest-config-contracts.ts` (G52). */
export const ExperimentIdSchema = z.string().regex(/^exp_[A-Za-z0-9-]{8,64}$/, "实验组 ID 无效。");

export const BacktestRunRequestSchema = z
  .object({ config: BacktestConfigSchema, experimentId: ExperimentIdSchema.optional() })
  .strict();
export type BacktestRunRequest = z.infer<typeof BacktestRunRequestSchema>;

const N = z.number().nullable();

const MetricsSchema = z.object({
  cagrPct: N,
  volatilityPct: N,
  maxDrawdownPct: N,
  sharpe: N,
  sortino: N,
  turnoverPct: N,
  totalReturnPct: N,
  finalNav: z.number(),
  years: z.number(),
});

const DeflatedSchema = z.object({
  deflatedSharpe: z.number(),
  expectedMaxSharpe: z.number(),
  sharpe: z.number(),
  trials: z.number(),
  observations: z.number(),
  skew: z.number(),
  kurtosis: z.number(),
});

const WalkForwardSchema = z.object({
  folds: z.array(
    z.object({
      trainStart: z.string(),
      trainEnd: z.string(),
      testStart: z.string(),
      testEnd: z.string(),
      chosen: z.number(),
      inSampleSharpe: N,
      outOfSampleSharpe: N,
    }),
  ),
  inSampleSharpe: N,
  outOfSampleSharpe: N,
});

const HeatmapSchema = z.object({
  rowKey: z.string(),
  colKey: z.string(),
  rows: z.array(z.number()),
  cols: z.array(z.number()),
  sharpe: z.array(z.array(N)),
  cagrPct: z.array(z.array(N)),
  center: z.tuple([z.number(), z.number()]),
});

export const StrategyLabResultSchema = z.object({
  metrics: MetricsSchema,
  benchmark: MetricsSchema,
  totals: z.object({
    commission: z.number(),
    slippage: z.number(),
    dividends: z.number(),
    contributions: z.number(),
    tradedNotional: z.number(),
    trades: z.number(),
  }),
  curve: z.array(
    z.object({
      date: z.string(),
      nav: z.number(),
      wealth: z.number(),
      benchmarkWealth: z.number(),
    }),
  ),
  honesty: z.object({
    runTrials: z.number(),
    experimentTrials: z.number(),
    deflated: DeflatedSchema.nullable(),
    pbo: z
      .object({
        pbo: z.number(),
        combinations: z.number(),
        blocks: z.number(),
        configs: z.number(),
      })
      .nullable(),
    walkForward: WalkForwardSchema.nullable(),
    sensitivity: HeatmapSchema,
  }),
  leverageMirror: z.object({
    leverage: z.number(),
    maintenancePct: z.number(),
    horizonDays: z.number(),
    maxDrawdownPct: z.number(),
    marginCallDropPct: z.number(),
    marginCallProbabilityPct: z.number(),
    wipedOut: z.boolean(),
  }),
  trialSharpes: z.array(z.number()),
  coverage: z.object({
    firstDate: z.string(),
    lastDate: z.string(),
    bars: z.number(),
    dividends: z.number(),
  }),
});

export const BacktestRunSchema = z.object({
  id: z.string(),
  experimentId: z.string(),
  createdAt: z.string(),
  config: BacktestConfigSchema,
  result: StrategyLabResultSchema,
  /** Price provenance recorded with the run (warehouse `price_bars_daily.source`). */
  priceSource: z.string(),
});
export type BacktestRun = z.infer<typeof BacktestRunSchema>;

export const BacktestRunSummarySchema = z.object({
  id: z.string(),
  experimentId: z.string(),
  createdAt: z.string(),
  ticker: z.string(),
  strategyKind: z.string(),
  trialCount: z.number(),
  sharpe: N,
  deflatedSharpe: N,
});
export type BacktestRunSummary = z.infer<typeof BacktestRunSummarySchema>;

export const BacktestRunListSchema = z.object({ runs: z.array(BacktestRunSummarySchema) });
