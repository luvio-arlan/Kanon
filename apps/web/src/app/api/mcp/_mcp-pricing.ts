import {
  type MarketQuoteSnapshot,
  type PriceBasis,
  repriceValuationSummary,
  resolvePriceBasis,
  resolveUsableQuote,
  type ThesisDetail,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { type KanonDb, listTheses } from "@kanon/core/db";
import { resolveLiveQuotes } from "../market/_live-quotes";

export type LiveQuotes = Readonly<Record<string, MarketQuoteSnapshot>>;
type WithDb = <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;

export async function loadLiveQuotes(
  withDb: WithDb,
  userId: string,
  ticker?: string,
  preloadedTickers?: readonly string[],
): Promise<LiveQuotes> {
  const tickers = ticker
    ? [ticker.trim().toUpperCase()]
    : preloadedTickers
      ? [...new Set(preloadedTickers.map((t) => t.trim().toUpperCase()).filter(Boolean))]
      : (await withDb((tx) => listTheses(tx, userId)))
          .filter((t) => t.status === "active")
          .map((t) => t.ticker);
  if (tickers.length === 0) return {};
  try {
    const { quotes } = await resolveLiveQuotes({ withDb, tickers, bypassCache: false });
    return quotes;
  } catch {
    return {};
  }
}

export function priceThesis(
  thesis: ThesisDetail,
  quotes: LiveQuotes,
): { valuation: ValuationScenarioSummary; price: PriceBasis } {
  const quote = resolveUsableQuote(thesis.ticker, quotes[thesis.ticker]);
  return {
    valuation: repriceValuationSummary(thesis.valuation, quote?.effectivePrice),
    price: resolvePriceBasis(thesis.currentPrice, quote),
  };
}

export function priceTheses(theses: readonly ThesisDetail[], quotes: LiveQuotes) {
  return theses.map((thesis) => {
    const { valuation, price } = priceThesis(thesis, quotes);
    return { thesis: { ...thesis, valuation }, price };
  });
}

type QuoteScope = { ticker?: string } | null;

function resourceQuoteScope(uri: unknown): QuoteScope {
  if (uri === "kanon://portfolio/summary") return {};
  const match = /^kanon:\/\/thesis\/([A-Za-z0-9.-]{1,10})$/.exec(String(uri ?? ""));
  return match?.[1] ? { ticker: match[1] } : null;
}

function toolQuoteScope(name: unknown, args: unknown): QuoteScope {
  if (name === "list_portfolio_theses" || name === "get_portfolio_calibration") return {};
  if (name !== "get_thesis_dossier") return null;
  const ticker = (args as Record<string, unknown> | undefined)?.ticker;
  return typeof ticker === "string" ? { ticker } : null;
}

export function liveQuoteScope(method: string, rpcParams: Record<string, unknown>): QuoteScope {
  if (method === "resources/read") return resourceQuoteScope(rpcParams.uri);
  if (method === "tools/call") return toolQuoteScope(rpcParams.name, rpcParams.arguments);
  return null;
}
