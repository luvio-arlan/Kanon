"use client";

import type { PortfolioPerformanceResponse } from "@kanon/core";
import { useCallback, useEffect, useState } from "react";
import {
  apiLoadPortfolioLedger,
  apiLoadPortfolioPerformance,
  type LedgerAccountRow,
} from "./inbox-ledger-api";

export function useLedgerSheetData(open: boolean) {
  const [accounts, setAccounts] = useState<LedgerAccountRow[]>([]);
  const [perf, setPerf] = useState<PortfolioPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    void Promise.all([apiLoadPortfolioLedger(), apiLoadPortfolioPerformance()]).then(
      ([acctsRes, perfData]) => {
        if (acctsRes.ok) setAccounts(acctsRes.accounts);
        else setError(acctsRes.error);
        setPerf(perfData);
        setLoading(false);
      },
    );
  }, [open]);
  useEffect(() => reload(), [reload]);
  return { active: accounts[0], perf, loading, error, reload };
}
