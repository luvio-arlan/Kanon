"use client";

import type { MarketQuoteSnapshot, PriceChoice, ThesisDetail } from "@kanon/core";
import { useMemo, useState } from "react";
import { apiCalibratePrices } from "./cockpit-api";
import type { useCockpitState } from "./cockpit-state";

function toggleCompareList(prev: string[], id: string): string[] {
  if (prev.includes(id)) return prev.filter((x) => x !== id);
  return prev.length < 3 ? [...prev, id] : prev;
}

function usePriceRefreshAction(
  setTheses: ReturnType<typeof useCockpitState>["setTheses"],
  onMergeQuotes?: (next: Record<string, MarketQuoteSnapshot>) => void,
) {
  const [refreshingPrices, setRefreshingPrices] = useState(false);
  const [priceOpen, setPriceOpen] = useState(false);
  const applyPrices = async (selection: PriceChoice[]) => {
    if (!selection.length || refreshingPrices) return;
    setRefreshingPrices(true);
    try {
      const result = await apiCalibratePrices(selection);
      if (result) {
        const received = new Map(result.theses.map((row) => [row.id, row]));
        setTheses((current) =>
          current.map((row) => {
            const next = received.get(row.id);
            return next && next.updatedAt >= row.updatedAt ? next : row;
          }),
        );
        setPriceOpen(false);
        if (result.quotes) onMergeQuotes?.(result.quotes);
      }
    } finally {
      setRefreshingPrices(false);
    }
  };
  return { refreshingPrices, priceOpen, setPriceOpen, applyPrices };
}

export function usePortfolioOverlayState(
  ui: ReturnType<typeof useCockpitState>,
  onMergeQuotes?: (next: Record<string, MarketQuoteSnapshot>) => void,
) {
  const calibration = usePriceRefreshAction(ui.setTheses, onMergeQuotes);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [stressOpen, setStressOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const compareTheses = useMemo(
    () => ui.theses.filter((t) => compareIds.includes(t.id)),
    [ui.theses, compareIds],
  );
  const toggleCompare = (id: string) => setCompareIds((prev) => toggleCompareList(prev, id));
  const clearCompare = () => {
    setCompareIds([]);
    setCompareOpen(false);
  };
  const onCreated = (created: ThesisDetail) => {
    ui.setTheses((p) => [...p, created]);
    ui.router.push(`/thesis/${created.id}`);
  };
  const onImported = (imp: ThesisDetail, mode: "create_copy" | "overwrite") =>
    ui.setTheses((p) =>
      mode === "overwrite" ? p.map((t) => (t.id === imp.id ? imp : t)) : [...p, imp],
    );
  return {
    ...calibration,
    compareIds,
    compareOpen,
    setCompareOpen,
    compareTheses,
    toggleCompare,
    clearCompare,
    importOpen,
    setImportOpen,
    stressOpen,
    setStressOpen,
    calibrationOpen,
    setCalibrationOpen,
    onCreated,
    onImported,
  };
}
