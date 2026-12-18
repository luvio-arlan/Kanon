"use client";

import type { MarketDataSource, MarketQuoteSnapshot } from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMarketQuotes, readFreshQuotes } from "@/shared/lib/fetch-market-quotes";

export interface LiveMarketQuotesState {
  quotes: Record<string, MarketQuoteSnapshot>;
  activeSource: MarketDataSource | "none";
  fetchedAt: string | null;
  loading: boolean;
  settled: boolean;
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

export function useLiveMarketQuotes(tickers: readonly string[]): LiveMarketQuotesState {
  const tickerKey = toTickerKey(tickers);
  const [snapshot, setSnapshot] = useState<QuoteSnapshot>(
    () => readFreshQuotes(tickerKey) ?? EMPTY_SNAPSHOT,
  );
  const [loading, setLoading] = useState(false);
  const [settled, setSettled] = useState(() => readFreshQuotes(tickerKey) !== null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchBatch = useCallback(
    async (force = false) => {
      const fresh = force ? null : readFreshQuotes(tickerKey);
      if (!tickerKey || fresh) {
        if (fresh) setSnapshot(fresh);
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
      setSnapshot(res.data);
    },
    [tickerKey],
  );

  useEffect(() => {
    void fetchBatch(false);
    return () => abortRef.current?.abort();
  }, [fetchBatch]);

  const mergeQuotes = useCallback((next: Record<string, MarketQuoteSnapshot>) => {
    setSnapshot((prev) => ({
      ...prev,
      quotes: { ...prev.quotes, ...next },
      fetchedAt: new Date().toISOString(),
    }));
  }, []);

  return { ...snapshot, loading, settled, refresh: fetchBatch, mergeQuotes };
}
