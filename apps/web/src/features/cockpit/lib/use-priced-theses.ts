"use client";

import { repriceWithQuotes, type ThesisDetail } from "@kanon/core";
import { useCallback, useMemo, useState } from "react";
import { useLiveMarketQuotes } from "./use-live-market-quotes";

export function usePricedTheses(theses: readonly ThesisDetail[]) {
  const activeTickers = useMemo(
    () => theses.filter((t) => t.status === "active").map((t) => t.ticker),
    [theses],
  );
  const market = useLiveMarketQuotes(activeTickers);
  const pricedTheses = useMemo(
    () => repriceWithQuotes(theses, market.quotes),
    [theses, market.quotes],
  );
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewThesis = useMemo(
    () => (previewId ? (pricedTheses.find((t) => t.id === previewId) ?? null) : null),
    [pricedTheses, previewId],
  );
  const setPreviewThesis = useCallback((thesis: ThesisDetail | null) => {
    setPreviewId(thesis?.id ?? null);
  }, []);
  return { market, pricedTheses, previewThesis, setPreviewThesis };
}
