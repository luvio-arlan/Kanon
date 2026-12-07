import { z } from "zod";
import { TickerSymbolSchema } from "../../schemas/research";
import { IsoDateSchema } from "../intel/primitives";

/**
 * WP5 Strategy Lab configuration. Zero-leverage by construction: every object is `.strict()`,
 * weights are capped at 100%, and no key may name leverage, margin, borrowing or shorting
 * (L1 guard `backtest-config-no-leverage` scans this file).
 */
export const BACKTEST_STRATEGY_KINDS = [
  "dca",
  "value_averaging",
  "periodic_rebalance",
  "valuation_band",
  "thesis_rule",
] as const;
export type BacktestStrategyKind = (typeof BACKTEST_STRATEGY_KINDS)[number];

const WeightPct = z.number().min(0).max(100);
const EveryDays = z.number().int().min(1).max(252);
const Contribution = z.number().min(0).max(100_000_000);

const DcaSchema = z
  .object({
    kind: z.literal("dca"),
    contribution: Contribution,
    everyDays: EveryDays,
    initialInvestPct: WeightPct,
  })
  .strict();

const ValueAveragingSchema = z
  .object({
    kind: z.literal("value_averaging"),
    contribution: Contribution,
    everyDays: EveryDays,
    targetGrowthPct: z.number().min(-50).max(100),
    allowSell: z.boolean(),
  })
  .strict();

const PeriodicRebalanceSchema = z
  .object({
    kind: z.literal("periodic_rebalance"),
    targetWeightPct: WeightPct,
    everyDays: EveryDays,
  })
  .strict();

const ValuationBandSchema = z
  .object({
    kind: z.literal("valuation_band"),
    metric: z.enum(["pe", "fcf_yield"]),
    cheap: z.number().min(-100).max(500),
    rich: z.number().min(-100).max(500),
    maxWeightPct: WeightPct,
    minWeightPct: WeightPct,
  })
  .strict();

const ThesisRuleSchema = z
  .object({
    kind: z.literal("thesis_rule"),
    exitPe: z.number().min(1).max(200),
    epsGrowthPct: z.number().min(-50).max(100),
    horizonYears: z.number().min(1).max(10),
    buyHurdlePct: z.number().min(-50).max(100),
    sellHurdlePct: z.number().min(-50).max(100),
    maxWeightPct: WeightPct,
  })
  .strict();

export const BacktestStrategySchema = z.discriminatedUnion("kind", [
  DcaSchema,
  ValueAveragingSchema,
  PeriodicRebalanceSchema,
  ValuationBandSchema,
  ThesisRuleSchema,
]);
export type BacktestStrategy = z.infer<typeof BacktestStrategySchema>;
export type BacktestStrategyOf<K extends BacktestStrategyKind> = Extract<
  BacktestStrategy,
  { kind: K }
>;

/** Returns the first semantic problem with a strategy, or null when it is runnable. */
export function strategyIssue(s: BacktestStrategy): string | null {
  if (s.kind === "valuation_band") {
    if (s.minWeightPct > s.maxWeightPct) return "最低仓位不能高于最高仓位。";
    const ordered = s.metric === "pe" ? s.cheap < s.rich : s.cheap > s.rich;
    if (!ordered)
      return s.metric === "pe" ? "低估线须低于高估线。" : "低估收益率须高于高估收益率。";
  }
  if (s.kind === "thesis_rule" && s.buyHurdlePct <= s.sellHurdlePct) {
    return "买点 IRR 须高于卖点 IRR。";
  }
  return null;
}

export const BacktestConfigSchema = z
  .object({
    ticker: TickerSymbolSchema,
    startDate: IsoDateSchema,
    endDate: IsoDateSchema,
    initialCapital: z.number().min(0).max(1_000_000_000),
    commissionBps: z.number().min(0).max(100),
    slippageBps: z.number().min(0).max(100),
    reinvestDividends: z.boolean(),
    riskFreeRatePct: z.number().min(0).max(20),
    strategy: BacktestStrategySchema,
  })
  .strict()
  .superRefine((cfg, ctx) => {
    if (cfg.startDate >= cfg.endDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "结束日须晚于开始日。" });
    }
    const funded =
      cfg.initialCapital > 0 ||
      ((cfg.strategy.kind === "dca" || cfg.strategy.kind === "value_averaging") &&
        cfg.strategy.contribution > 0);
    if (!funded) {
      ctx.addIssue({ code: "custom", path: ["initialCapital"], message: "初始资金须大于 0。" });
    }
    const issue = strategyIssue(cfg.strategy);
    if (issue) ctx.addIssue({ code: "custom", path: ["strategy"], message: issue });
  });
export type BacktestConfig = z.infer<typeof BacktestConfigSchema>;
