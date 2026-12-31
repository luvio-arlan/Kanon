"use client";

import { type MarketQuoteSnapshot, resolveUsableQuote } from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuoteRefetchTriggers } from "@/shared/hooks/use-quote-refetch-triggers";
import {
  fetchMarketQuotes,
  readCachedQuotesForCurrentProvider as readFreshQuotes,
} from "@/shared/lib/fetch-market-quotes";

type QuoteFetchResult = Awaited<ReturnType<typeof fetchMarketQuotes>>;

function quoteOutcome(res: QuoteFetchResult, clean: string) {
  if (!res.ok) return { quote: null, error: res.error };
  const quote = res.data.quotes[clean] ?? null;
  return { quote, error: quote ? null : `${clean} 暂无行情报价` };
}

function cachedQuote(clean: string, force: boolean) {
  return force ? null : (readFreshQuotes(clean)?.quotes[clean] ?? null);
}

export function useThesisLiveQuote(ticker: string) {
  const clean = ticker.trim().toUpperCase();
  const [quote, setQuote] = useState<MarketQuoteSnapshot | null>(
    () => readFreshQuotes(clean)?.quotes[clean] ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState(() => readFreshQuotes(clean) !== null);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(
    async (force = false) => {
      if (!clean) {
        setSettled(true);
        return;
      }
      const fresh = cachedQuote(clean, force);
      if (fresh) {
        setError(null);
        setQuote(fresh);
        setSettled(true);
        return;
      }
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      const res = await fetchMarketQuotes(clean, force, ctrl.signal).finally(() => {
        if (abortRef.current !== ctrl) return;
        setLoading(false);
        setSettled(true);
      });
      if (ctrl.signal.aborted) return;
      const outcome = quoteOutcome(res, clean);
      setError(outcome.error);
      if (res.ok) setQuote(outcome.quote);
    },
    [clean],
  );

  useEffect(() => {
    void refresh(false);
    return () => abortRef.current?.abort();
  }, [refresh]);

  const refetchIfStale = useCallback(() => void refresh(false), [refresh]);
  useQuoteRefetchTriggers(refetchIfStale);

  return { quote: resolveUsableQuote(clean, quote) ?? null, loading, settled, error, refresh };
}
