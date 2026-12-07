import type { BacktestStrategy, BacktestStrategyOf } from "../../contracts/lab";
import { hurdleEntryPrice } from "../hurdle-ladder";
import type { StrategyDay, StrategyDecision, StrategyRunner } from "./types";

const TRADING_DAYS = 252;
/** valuation_band trades only when the target weight moves at least this far (limits churn). */
const BAND_TOLERANCE = 0.05;

const isTick = (day: StrategyDay, everyDays: number) => day.index % everyDays === 0;

function dcaRunner(s: BacktestStrategyOf<"dca">, initialCapital: number): StrategyRunner {
  return {
    contribution: (day) => (isTick(day, s.everyDays) ? s.contribution : 0),
    decide(day) {
      const initial = day.index === 0 ? (initialCapital * s.initialInvestPct) / 100 : 0;
      const amount = initial + (isTick(day, s.everyDays) ? s.contribution : 0);
      return amount > 0 ? { type: "buy_notional", amount } : null;
    },
  };
}

function valueAveragingRunner(s: BacktestStrategyOf<"value_averaging">): StrategyRunner {
  const growthPerTick = (1 + s.targetGrowthPct / 100) ** (s.everyDays / TRADING_DAYS);
  let target = 0;
  return {
    contribution: (day) => (isTick(day, s.everyDays) ? s.contribution : 0),
    decide(day) {
      if (!isTick(day, s.everyDays)) return null;
      target = target * growthPerTick + s.contribution;
      return { type: "target_value", value: target, allowSell: s.allowSell };
    },
  };
}

function rebalanceRunner(s: BacktestStrategyOf<"periodic_rebalance">): StrategyRunner {
  return {
    contribution: () => 0,
    decide: (day) =>
      isTick(day, s.everyDays) ? { type: "target_weight", weight: s.targetWeightPct / 100 } : null,
  };
}

/** P/E (price / TTM EPS) or FCF yield % (FCF per share / price); null when not meaningful. */
export function valuationMetric(day: StrategyDay, metric: "pe" | "fcf_yield"): number | null {
  const f = day.fundamentals;
  if (!f) return null;
  if (metric === "pe") return f.epsTtm !== null && f.epsTtm > 0 ? day.price / f.epsTtm : null;
  return f.fcfPerShare !== null ? (f.fcfPerShare / day.price) * 100 : null;
}

function currentWeight(day: StrategyDay): number {
  const nav = day.cash + day.shares * day.price;
  return nav > 0 ? (day.shares * day.price) / nav : 0;
}

function valuationBandRunner(s: BacktestStrategyOf<"valuation_band">): StrategyRunner {
  const span = s.rich - s.cheap;
  return {
    contribution: () => 0,
    decide(day): StrategyDecision {
      const v = valuationMetric(day, s.metric);
      if (v === null) return null;
      const t = Math.min(1, Math.max(0, (v - s.cheap) / span));
      const weight = (s.maxWeightPct - t * (s.maxWeightPct - s.minWeightPct)) / 100;
      const drift = Math.abs(weight - currentWeight(day));
      const exitAll = weight === 0 && day.shares > 0;
      return drift >= BAND_TOLERANCE || exitAll ? { type: "target_weight", weight } : null;
    },
  };
}

/**
 * IRR ladder on a point-in-time target: exit P/E × visible TTM EPS grown over the horizon.
 * Buy to the cap when price is at or below the buy-hurdle rung, exit at or above the sell rung.
 */
function thesisRuleRunner(s: BacktestStrategyOf<"thesis_rule">): StrategyRunner {
  return {
    contribution: () => 0,
    decide(day): StrategyDecision {
      const eps = day.fundamentals?.epsTtm ?? null;
      if (eps === null || eps <= 0) return null;
      const target = s.exitPe * eps * (1 + s.epsGrowthPct / 100) ** s.horizonYears;
      const buyRung = hurdleEntryPrice(target, s.buyHurdlePct, s.horizonYears);
      const sellRung = hurdleEntryPrice(target, s.sellHurdlePct, s.horizonYears);
      const cap = s.maxWeightPct / 100;
      if (day.price <= buyRung && currentWeight(day) < cap - BAND_TOLERANCE) {
        return { type: "target_weight", weight: cap };
      }
      if (day.price >= sellRung && day.shares > 0) return { type: "target_weight", weight: 0 };
      return null;
    },
  };
}

export function createStrategyRunner(
  strategy: BacktestStrategy,
  initialCapital: number,
): StrategyRunner {
  switch (strategy.kind) {
    case "dca":
      return dcaRunner(strategy, initialCapital);
    case "value_averaging":
      return valueAveragingRunner(strategy);
    case "periodic_rebalance":
      return rebalanceRunner(strategy);
    case "valuation_band":
      return valuationBandRunner(strategy);
    case "thesis_rule":
      return thesisRuleRunner(strategy);
  }
}

export function strategyNeedsFundamentals(strategy: BacktestStrategy): boolean {
  return strategy.kind === "valuation_band" || strategy.kind === "thesis_rule";
}
