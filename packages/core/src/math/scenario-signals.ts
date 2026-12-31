import { resolveThesisCurrency } from "../contracts/intel/primitives";
import type { AgentPriceEvidence, MarketQuoteSnapshot } from "../contracts/market-contracts";
import type { ThesisDetail } from "../schemas/research";
import { MAX_VALUATION_PRICE, type ValuationScenarioSummary } from "../schemas/thesis";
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
>(items: readonly T[], quotes: Readonly<Record<string, RepricingQuote | undefined>>): T[] {
  return items.map((item) => {
    const quote = resolveUsableQuote(item.ticker, quotes[item.ticker]);
    const valuation = repriceValuationSummary(item.valuation, quote?.effectivePrice);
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
type RepricingQuote = Pick<MarketQuoteSnapshot, "effectivePrice"> &
  Partial<Pick<MarketQuoteSnapshot, "ticker" | "currency">>;

export function resolveUsableQuote<T extends RepricingQuote>(
  ticker: string,
  quote: T | null | undefined,
): T | undefined {
  if (
    !quote ||
    !Number.isFinite(quote.effectivePrice) ||
    quote.effectivePrice <= 0 ||
    quote.effectivePrice > MAX_VALUATION_PRICE
  )
    return undefined;
  const key = ticker.trim().toUpperCase();
  if (quote.ticker && quote.ticker.trim().toUpperCase() !== key) return undefined;
  const currency = quote.currency?.trim();
  if (currency === "GBp") return undefined;
  if (currency && currency.toUpperCase() !== resolveThesisCurrency({ ticker: key }))
    return undefined;
  return quote;
}

export function resolveQuoteTimes(
  quote?: Pick<MarketQuoteSnapshot, "asOf" | "retrievedAt" | "timeBasis">,
) {
  const retrievalOnly = quote?.timeBasis === "retrieved";
  return {
    quoteAsOf: quote && !retrievalOnly ? quote.asOf : null,
    retrievedAt: quote?.retrievedAt ?? (retrievalOnly ? quote.asOf : undefined),
  };
}

export function priceResearchThesis(thesis: ThesisDetail, raw?: MarketQuoteSnapshot | null) {
  const candidate = resolveUsableQuote(thesis.ticker, raw);
  const valuation = repriceValuationSummary(thesis.valuation, candidate?.effectivePrice);
  const quote =
    candidate && Math.abs(valuation.currentPrice - candidate.effectivePrice) <= 0.005
      ? candidate
      : undefined;
  const priceEvidence: AgentPriceEvidence = {
    currentPrice: valuation.currentPrice,
    referencePrice: thesis.currentPrice,
    referencePriceSetAt: thesis.referencePriceSetAt,
    source: quote?.source ?? "reference",
    currency: resolveThesisCurrency({ ticker: thesis.ticker }),
    label: quote ? effectiveQuoteBasis(quote).label : "档案参考价",
    ...resolveQuoteTimes(quote),
  };
  return { thesis: { ...thesis, valuation, currentPrice: valuation.currentPrice }, priceEvidence };
}

export function computePriceDelta(
  current: number | null,
  reference: number | null,
): { change: number | null; changePct: number | null } {
  if (current === null || reference === null || reference <= 0) {
    return { change: null, changePct: null };
  }
  const change = roundTo(current - reference, 2);
  const changePct = roundTo(((current - reference) / reference) * 100, 2);
  return { change, changePct };
}

type QuoteTerms = Pick<
  MarketQuoteSnapshot,
  | "sessionState"
  | "effectivePrice"
  | "regularPrice"
  | "previousClose"
  | "regularChangePct"
  | "preMarketPrice"
  | "preMarketChangePct"
  | "postMarketPrice"
  | "postMarketChangePct"
>;

function quoteChange(current: number, base: number | null, reported: number | null) {
  return reported === null ? null : computePriceDelta(current, base).changePct;
}

export const PRICE_CHOICE_LABEL = {
  pre: "盘前价",
  post: "盘后价",
  regular: "常规价",
  trade: "最新成交价",
} as const;

export function effectiveQuoteBasis(q: QuoteTerms) {
  const { effectivePrice, regularPrice, sessionState } = q;
  if (sessionState === "PRE" && effectivePrice === q.preMarketPrice) {
    return {
      kind: "pre",
      label: PRICE_CHOICE_LABEL.pre,
      changePct: quoteChange(effectivePrice, regularPrice, q.preMarketChangePct),
      baseline: regularPrice,
      baseLabel: "常规价",
    } as const;
  }
  if (
    (sessionState === "POST" || sessionState === "CLOSED") &&
    effectivePrice === q.postMarketPrice &&
    (sessionState === "POST" || effectivePrice !== regularPrice)
  ) {
    return {
      kind: "post",
      label: PRICE_CHOICE_LABEL.post,
      changePct: quoteChange(effectivePrice, regularPrice, q.postMarketChangePct),
      baseline: regularPrice,
      baseLabel: "常规价",
    } as const;
  }
  if (effectivePrice === regularPrice) {
    return {
      kind: "regular",
      label: PRICE_CHOICE_LABEL.regular,
      changePct: quoteChange(effectivePrice, q.previousClose, q.regularChangePct),
      baseline: q.previousClose,
      baseLabel: "前收盘",
    } as const;
  }
  return {
    kind: "trade",
    label: PRICE_CHOICE_LABEL.trade,
    changePct: null,
    baseline: null,
    baseLabel: "比较基准",
  } as const;
}
