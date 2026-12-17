import type { ValuationScenarioSummary } from "../schemas/thesis";
import { repriceValuationSummary, roundTo } from "./valuation-scenarios";

export type ScenarioBreach =
  | { kind: "within" }
  | { kind: "above_bull" | "below_bear"; boundPrice: number; distancePct: number };

function relativeGapPct(high: number, low: number): number {
  return ((high - low) / low) * 100;
}

export function detectScenarioBreach(
  summary: Pick<ValuationScenarioSummary, "currentPrice" | "bear" | "bull">,
): ScenarioBreach {
  const price = summary.currentPrice;
  const bear = summary.bear.targetPrice;
  const bull = summary.bull.targetPrice;
  if (![price, bear, bull].every((v) => Number.isFinite(v) && v > 0)) return { kind: "within" };
  if (price > bull && relativeGapPct(price, bull) >= 0.05) {
    return {
      kind: "above_bull",
      boundPrice: bull,
      distancePct: roundTo(((price - bull) / bull) * 100, 1),
    };
  }
  if (price < bear && relativeGapPct(bear, price) >= 0.05) {
    return {
      kind: "below_bear",
      boundPrice: bear,
      distancePct: roundTo(((bear - price) / bear) * 100, 1),
    };
  }
  return { kind: "within" };
}

export function scenarioBreachMessage(
  breach: ScenarioBreach,
  priceLabel = "现价",
): { title: string; hint: string } | null {
  if (breach.kind === "above_bull") {
    return {
      title: `${priceLabel}高于乐观目标 ${breach.distancePct.toFixed(1)}%`,
      hint: "价格已越过你最乐观的情景。重新审视 EPS 与估值倍数：是假设低估了，还是市场预期过热？",
    };
  }
  if (breach.kind === "below_bear") {
    return {
      title: `${priceLabel}低于悲观目标 ${breach.distancePct.toFixed(1)}%`,
      hint: "价格已跌破你最悲观的情景。先排查是否存在尚未纳入的风险，再判断是否为机会。",
    };
  }
  return null;
}

export function repriceWithQuotes<
  T extends { ticker: string; valuation: ValuationScenarioSummary },
>(
  items: readonly T[],
  quotes: Readonly<Record<string, { effectivePrice: number } | undefined>>,
): T[] {
  return items.map((item) => {
    const valuation = repriceValuationSummary(item.valuation, quotes[item.ticker]?.effectivePrice);
    return valuation === item.valuation ? item : { ...item, valuation };
  });
}

export interface PriceBasis {
  currentPrice: number;
  referencePrice: number;
  basis: "live" | "reference";
  quoteAsOf: string | null;
}

export function resolvePriceBasis(
  referencePrice: number,
  quote: { effectivePrice: number; asOf: string } | undefined,
): PriceBasis {
  if (quote && Number.isFinite(quote.effectivePrice) && quote.effectivePrice > 0) {
    return {
      currentPrice: quote.effectivePrice,
      referencePrice,
      basis: "live",
      quoteAsOf: quote.asOf,
    };
  }
  return { currentPrice: referencePrice, referencePrice, basis: "reference", quoteAsOf: null };
}
