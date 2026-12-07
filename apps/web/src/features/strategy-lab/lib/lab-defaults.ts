import type { BacktestConfig, BacktestStrategy, BacktestStrategyKind } from "@kanon/core";

export const STRATEGY_TABS: ReadonlyArray<{ id: BacktestStrategyKind; label: string }> = [
  { id: "dca", label: "定投" },
  { id: "value_averaging", label: "价值平均" },
  { id: "periodic_rebalance", label: "定期再平衡" },
  { id: "valuation_band", label: "估值区间" },
  { id: "thesis_rule", label: "IRR 阶梯" },
];

const DEFAULT_STRATEGIES: { [K in BacktestStrategyKind]: Extract<BacktestStrategy, { kind: K }> } =
  {
    dca: { kind: "dca", contribution: 2000, everyDays: 21, initialInvestPct: 0 },
    value_averaging: {
      kind: "value_averaging",
      contribution: 2000,
      everyDays: 21,
      targetGrowthPct: 8,
      allowSell: true,
    },
    periodic_rebalance: { kind: "periodic_rebalance", targetWeightPct: 60, everyDays: 63 },
    valuation_band: {
      kind: "valuation_band",
      metric: "pe",
      cheap: 15,
      rich: 30,
      maxWeightPct: 100,
      minWeightPct: 0,
    },
    thesis_rule: {
      kind: "thesis_rule",
      exitPe: 18,
      epsGrowthPct: 10,
      horizonYears: 3,
      buyHurdlePct: 15,
      sellHurdlePct: 5,
      maxWeightPct: 100,
    },
  };

export function defaultStrategy(kind: BacktestStrategyKind): BacktestStrategy {
  return { ...DEFAULT_STRATEGIES[kind] };
}

function isoYearsAgo(years: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

export function defaultConfig(ticker = ""): BacktestConfig {
  return {
    ticker,
    startDate: isoYearsAgo(5),
    endDate: isoYearsAgo(0),
    initialCapital: 100_000,
    commissionBps: 5,
    slippageBps: 5,
    reinvestDividends: true,
    riskFreeRatePct: 4,
    strategy: defaultStrategy("periodic_rebalance"),
  };
}

export interface ParamField {
  key: string;
  label: string;
  step: number;
  suffix?: string;
}

/** Numeric parameters per strategy; booleans / enums are rendered separately. */
export const PARAM_FIELDS: Record<BacktestStrategyKind, readonly ParamField[]> = {
  dca: [
    { key: "contribution", label: "每期投入", step: 100, suffix: "$" },
    { key: "everyDays", label: "间隔交易日", step: 1 },
    { key: "initialInvestPct", label: "首日投入初始资金", step: 5, suffix: "%" },
  ],
  value_averaging: [
    { key: "contribution", label: "每期目标增量", step: 100, suffix: "$" },
    { key: "everyDays", label: "间隔交易日", step: 1 },
    { key: "targetGrowthPct", label: "目标年增长", step: 0.5, suffix: "%" },
  ],
  periodic_rebalance: [
    { key: "targetWeightPct", label: "目标仓位", step: 5, suffix: "%" },
    { key: "everyDays", label: "间隔交易日", step: 1 },
  ],
  valuation_band: [
    { key: "cheap", label: "低估线", step: 0.5 },
    { key: "rich", label: "高估线", step: 0.5 },
    { key: "maxWeightPct", label: "最高仓位", step: 5, suffix: "%" },
    { key: "minWeightPct", label: "最低仓位", step: 5, suffix: "%" },
  ],
  thesis_rule: [
    { key: "exitPe", label: "退出 P/E", step: 0.5, suffix: "x" },
    { key: "epsGrowthPct", label: "EPS 年增长", step: 0.5, suffix: "%" },
    { key: "horizonYears", label: "持有年限", step: 1 },
    { key: "buyHurdlePct", label: "买点 IRR", step: 1, suffix: "%" },
    { key: "sellHurdlePct", label: "卖点 IRR", step: 1, suffix: "%" },
    { key: "maxWeightPct", label: "最高仓位", step: 5, suffix: "%" },
  ],
};

/** Display labels for the sensitivity axes returned by the lab (`rowKey` / `colKey`). */
export const AXIS_LABELS: Record<string, string> = {
  everyDays: "间隔",
  initialInvestPct: "首日投入",
  targetGrowthPct: "目标增长",
  targetWeightPct: "仓位",
  cheap: "低估线",
  rich: "高估线",
  buyHurdlePct: "买点 IRR",
  exitPe: "退出 P/E",
};
