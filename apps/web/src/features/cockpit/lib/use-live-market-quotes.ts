"use client";

import type { MarketDataSource, MarketQuoteSnapshot } from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuoteRefetchTriggers } from "@/shared/hooks/use-quote-refetch-triggers";
import {
  fetchMarketQuotes,
  mergeQuoteSnapshot,
  readCachedQuotesForCurrentProvider,
} from "@/shared/lib/fetch-market-quotes";

export interface LiveMarketQuotesState {
  quotes: Record<string, MarketQuoteSnapshot>;
  activeSource: MarketDataSource | "none";
  fetchedAt: string | null;
  loading: boolean;
  settled: boolean;
  error: string | null;
  refresh: (force?: boolean) => Promise<void>;
  mergeQuotes: (next: Record<string, MarketQuoteSnapshot>) => void;
}

interface QuoteSnapshot {
  quotes: Record<string, MarketQuoteSnapshot>;
  activeSource: MarketDataSource | "none";
  fetchedAt: string | null;
}

const EMPTY_SNAPSHOT: QuoteSnapshot = { quotes: {}, activeSource: "none", fetchedAt: null };

function toTickerKey(tickers: readonly string[]): string {
  return [...new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))].sort().join(",");
}

function cachedSnapshot(tickerKey: string, force: boolean) {
  return force ? null : readCachedQuotesForCurrentProvider(tickerKey);
}

export function useLiveMarketQuotes(tickers: readonly string[]): LiveMarketQuotesState {
  const tickerKey = toTickerKey(tickers);
  const [snapshot, setSnapshot] = useState<QuoteSnapshot>(
    () => readCachedQuotesForCurrentProvider(tickerKey) ?? EMPTY_SNAPSHOT,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState(
    () => readCachedQuotesForCurrentProvider(tickerKey) !== null,
  );
  const abortRef = useRef<AbortController | null>(null);

  const fetchBatch = useCallback(
    async (force = false) => {
      const fresh = cachedSnapshot(tickerKey, force);
      if (fresh) setSnapshot(fresh);
      if (!tickerKey || fresh) return void setSettled(true);
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      const settleIfCurrent = () => {
        if (abortRef.current !== ctrl) return;
        setLoading(false);
        setSettled(true);
      };
      const res = await fetchMarketQuotes(tickerKey, force, ctrl.signal).finally(settleIfCurrent);
      if (ctrl.signal.aborted) return;
      setError(res.ok ? null : res.error);
      if (res.ok) setSnapshot(res.data);
    },
    [tickerKey],
  );

  useEffect(() => {
    void fetchBatch(false);
    return () => abortRef.current?.abort();
  }, [fetchBatch]);

  const refetchIfStale = useCallback(() => void fetchBatch(false), [fetchBatch]);
  useQuoteRefetchTriggers(refetchIfStale);

  const mergeQuotes = useCallback((next: Record<string, MarketQuoteSnapshot>) => {
    setSnapshot((prev) => mergeQuoteSnapshot(prev, next));
  }, []);

  return { ...snapshot, loading, settled, error, refresh: fetchBatch, mergeQuotes };
}
