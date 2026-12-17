"use client";

import type { MarketQuoteSnapshot } from "@kanon/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMarketQuotes } from "@/shared/lib/fetch-market-quotes";

export function useThesisLiveQuote(ticker: string) {
  const clean = ticker.trim().toUpperCase();
  const [quote, setQuote] = useState<MarketQuoteSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [settled, setSettled] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(
    async (force = false) => {
      if (!clean) {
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
      if (!ctrl.signal.aborted && res.ok && res.data.quotes[clean]) {
        setQuote(res.data.quotes[clean]);
      }
    },
    [clean],
  );

  useEffect(() => {
    void refresh(false);
    return () => abortRef.current?.abort();
  }, [refresh]);

  return { quote, loading, settled, refresh };
}
