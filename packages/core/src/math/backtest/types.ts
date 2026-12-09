export interface BacktestBar {
  date: string;
  close: number;
}

export interface BacktestSplit {
  exDate: string;
  ratio: number;
}

export interface BacktestDividend {
  exDate: string;
  amount: number;
}

export interface PitFundamentalSnapshot {
  filedAt: string;
  epsTtm: number | null;
  fcfPerShare: number | null;
}

export interface BacktestMarketData {
  bars: readonly BacktestBar[];
  splits: readonly BacktestSplit[];
  dividends: readonly BacktestDividend[];
  fundamentals: readonly PitFundamentalSnapshot[];
}

export interface BacktestCosts {
  commissionBps: number;
  slippageBps: number;
  reinvestDividends: boolean;
}

export interface EngineDay {
  date: string;
  nav: number;
  flow: number;
  ret: number;
}

export interface EngineTotals {
  commission: number;
  slippage: number;
  dividends: number;
  contributions: number;
  tradedNotional: number;
  trades: number;
}

export interface EngineRun {
  days: EngineDay[];
  totals: EngineTotals;
  finalShares: number;
  finalCash: number;
}

export type StrategyDecision =
  | { type: "buy_notional"; amount: number }
  | { type: "target_weight"; weight: number }
  | { type: "target_value"; value: number; allowSell: boolean }
  | null;

export interface StrategyDay {
  index: number;
  date: string;
  price: number;
  cash: number;
  shares: number;
  fundamentals: PitFundamentalSnapshot | null;
}

export interface StrategyRunner {
  contribution(day: StrategyDay): number;
  decide(day: StrategyDay): StrategyDecision;
}
