"use client";

import type { MarketDataSource, MarketQuoteSnapshot } from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMarketQuotes } from "@/shared/lib/fetch-market-quotes";

export interface LiveMarketQuotesState {
  quotes: Record<string, MarketQuoteSnapshot>;
  activeSource: MarketDataSource | "none";
  fetchedAt: string | null;
  loading: boolean;
  settled: boolean;
  refresh: (force?: boolean) => Promise<void>;
  mergeQuotes: (next: Record<string, MarketQuoteSnapshot>) => void;
}

export function useLiveMarketQuotes(tickers: readonly string[]): LiveMarketQuotesState {
  const tickerKey = [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))]
    .sort()
    .join(",");
  const [quotes, setQuotes] = useState<Record<string, MarketQuoteSnapshot>>({});
  const [activeSource, setActiveSource] = useState<MarketDataSource | "none">("none");
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [settled, setSettled] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const fetchBatch = useCallback(
    async (force = false) => {
      if (!tickerKey) {
        setSettled(true);
        return;
      }
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      const res = await fetchMarketQuotes(tickerKey, force, ctrl.signal).finally(() => {
        if (abortRef.current !== ctrl) return;
        setLoading(false);
        setSettled(true);
      });
      if (ctrl.signal.aborted || !res.ok) return;
      setQuotes(res.data.quotes);
      setActiveSource(res.data.activeSource);
      setFetchedAt(res.data.fetchedAt);
    },
    [tickerKey],
  );

  useEffect(() => {
    void fetchBatch(false);
    return () => abortRef.current?.abort();
  }, [fetchBatch]);

  const mergeQuotes = useCallback((next: Record<string, MarketQuoteSnapshot>) => {
    setQuotes((prev) => ({ ...prev, ...next }));
    setFetchedAt(new Date().toISOString());
  }, []);

  return { quotes, activeSource, fetchedAt, loading, settled, refresh: fetchBatch, mergeQuotes };
}
