import type {
  MarketQuoteSnapshot,
  PriceChoice,
  RefreshPricesRequest,
} from "../../contracts/market-contracts";
import type { ThesisDetail } from "../../schemas/research";
import { effectiveQuoteBasis, resolveUsableQuote } from "../scenario-signals";
import { roundTo } from "../valuation-scenarios";

type Dossier = Pick<ThesisDetail, "id" | "ticker" | "updatedAt" | "currentPrice" | "ownedByViewer">;
type Quote = Parameters<typeof effectiveQuoteBasis>[0] &
  Pick<MarketQuoteSnapshot, "source" | "ticker" | "currency">;

export function calibrationChoice(
  item: Dossier,
  quote: Quote | undefined,
  mode: RefreshPricesRequest["mode"],
): PriceChoice | null {
  if (!quote || item.ownedByViewer === false || !resolveUsableQuote(item.ticker, quote))
    return null;
  const value = mode === "regular" ? quote.regularPrice : quote.effectivePrice;
  const price = roundTo(value, 2);
  if (
    !resolveUsableQuote(item.ticker, { effectivePrice: value }) ||
    !(price > 0) ||
    price === roundTo(item.currentPrice, 2)
  )
    return null;
  return {
    thesisId: item.id,
    ticker: item.ticker,
    expectedUpdatedAt: item.updatedAt,
    price,
    source: quote.source,
    basis: mode === "regular" ? "regular" : effectiveQuoteBasis(quote).kind,
  };
}

export function matchesPriceChoice(a: PriceChoice, b: PriceChoice | null): boolean {
  return (
    !!b &&
    a.thesisId === b.thesisId &&
    a.ticker === b.ticker &&
    a.price === b.price &&
    a.expectedUpdatedAt === b.expectedUpdatedAt &&
    a.source === b.source &&
    a.basis === b.basis
  );
}

export function referencePriceDate(
  thesis: Pick<ThesisDetail, "referencePriceSetAt" | "currentPrice">,
  price = thesis.currentPrice,
) {
  if (price !== thesis.currentPrice) return "unavailable";
  return thesis.referencePriceSetAt?.slice(0, 10) ?? "unavailable";
}
