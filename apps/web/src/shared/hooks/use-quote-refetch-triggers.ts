"use client";

import { useEffect } from "react";
import { QUOTE_POLL_MS } from "../lib/fetch-market-quotes";

export function useQuoteRefetchTriggers(refetch: () => void) {
  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    const timer = setInterval(() => {
      if (visible() && navigator.onLine !== false) refetch();
    }, QUOTE_POLL_MS);
    const onVisible = () => {
      if (visible()) refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refetch);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refetch);
    };
  }, [refetch]);
}
