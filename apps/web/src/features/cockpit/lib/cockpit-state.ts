"use client";

import { calculateImpliedExpectations, type GlossaryTerm, type ThesisDetail } from "@kanon/core";
import { useTheme } from "@kanon/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import type {
  CockpitFilter,
  CockpitFilterCounts,
  CockpitSortBy,
  CockpitViewMode,
} from "../components/cockpit-header";
import { buildCockpitCommandGroups } from "../data/command-actions";
import { type CockpitViewState, DEFAULT_COCKPIT_VIEW } from "./cockpit-view-params";
import { useCockpitShortcuts } from "./use-cockpit-shortcuts";
import { useCockpitUrlSync } from "./use-cockpit-url-sync";
import { usePricedTheses } from "./use-priced-theses";

function matchesQuery(thesis: ThesisDetail, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${thesis.ticker} ${thesis.companyName} ${thesis.sectorTag}`.toLowerCase().includes(q);
}

function matchesFilter(thesis: ThesisDetail, filter: CockpitFilter, query: string): boolean {
  if (!matchesQuery(thesis, query)) return false;
  if (filter === "archived") return thesis.status === "archived_veto";
  if (thesis.status === "archived_veto") return false;
  if (filter === "attractive") return thesis.valuation.convictionZone === "attractive";
  if (filter === "attention") return thesis.hypotheses.some((h) => h.status === "warning");
  return true;
}

function computeFilterCounts(theses: readonly ThesisDetail[], query: string): CockpitFilterCounts {
  let all = 0;
  let attractive = 0;
  let attention = 0;
  let archived = 0;
  for (const t of theses) {
    if (!matchesQuery(t, query)) continue;
    if (t.status === "archived_veto") {
      archived += 1;
      continue;
    }
    all += 1;
    if (t.valuation.convictionZone === "attractive") attractive += 1;
    if (t.hypotheses.some((h) => h.status === "warning")) attention += 1;
  }
  return { all, attractive, attention, archived };
}

function sortTheses(items: readonly ThesisDetail[], sortBy: CockpitSortBy): ThesisDetail[] {
  const copy = [...items];
  if (sortBy === "odds") {
    return copy.sort(
      (a, b) => (b.valuation.riskRewardRatio ?? 99) - (a.valuation.riskRewardRatio ?? 99),
    );
  }
  if (sortBy === "cagr") {
    return copy.sort((a, b) => b.valuation.base.cagrPct - a.valuation.base.cagrPct);
  }
  if (sortBy === "margin") {
    return copy.sort(
      (a, b) =>
        calculateImpliedExpectations({ summary: b.valuation }).marginOfSafetyPct -
        calculateImpliedExpectations({ summary: a.valuation }).marginOfSafetyPct,
    );
  }
  return copy.sort((a, b) => Number(a.indexLabel) - Number(b.indexLabel));
}

function useFilteredTheses(
  pricedTheses: readonly ThesisDetail[],
  filter: CockpitFilter,
  query: string,
  sortBy: CockpitSortBy,
) {
  const visibleTheses = useMemo(
    () =>
      sortTheses(
        pricedTheses.filter((t) => matchesFilter(t, filter, query)),
        sortBy,
      ),
    [pricedTheses, filter, query, sortBy],
  );
  const filterCounts = useMemo(
    () => computeFilterCounts(pricedTheses, query),
    [pricedTheses, query],
  );
  return { visibleTheses, filterCounts };
}

function useCockpitCollection(initialTheses: ThesisDetail[], initialView: CockpitViewState) {
  const [prevInitial, setPrevInitial] = useState(initialTheses);
  const [theses, setTheses] = useState<ThesisDetail[]>(initialTheses);
  const [filter, setFilter] = useState<CockpitFilter>(initialView.filter);
  const [sortBy, setSortBy] = useState<CockpitSortBy>(initialView.sortBy);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<CockpitViewMode>(initialView.viewMode);
  useCockpitUrlSync({ viewMode, filter, sortBy });
  if (prevInitial !== initialTheses) {
    setPrevInitial(initialTheses);
    setTheses(initialTheses);
  }
  const { market, pricedTheses, previewThesis, setPreviewThesis } = usePricedTheses(theses);
  const { visibleTheses, filterCounts } = useFilteredTheses(pricedTheses, filter, query, sortBy);
  const replaceThesis = useCallback((updated: ThesisDetail) => {
    setTheses((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  }, []);
  const resetFilters = useCallback(() => {
    setFilter("all");
    setQuery("");
  }, []);
  return {
    theses: pricedTheses,
    market,
    setTheses,
    replaceThesis,
    filter,
    setFilter,
    filterCounts,
    resetFilters,
    sortBy,
    setSortBy,
    query,
    setQuery,
    viewMode,
    setViewMode,
    previewThesis,
    setPreviewThesis,
    visibleTheses,
  };
}

function useCardSelection(
  visibleTheses: readonly ThesisDetail[],
  resetKey: string,
  onOpen: (id: string) => void,
) {
  const [state, setState] = useState({ key: resetKey, index: -1 });
  const selectedIndex = state.key === resetKey ? state.index : -1;
  const count = visibleTheses.length;
  const moveSelection = useCallback(
    (delta: -1 | 1) => {
      if (count === 0) return;
      setState((prev) => {
        const cur = prev.key === resetKey ? prev.index : -1;
        const next =
          cur < 0 || cur >= count ? (delta > 0 ? 0 : count - 1) : (cur + delta + count) % count;
        return { key: resetKey, index: next };
      });
    },
    [count, resetKey],
  );
  const active = selectedIndex >= 0 && selectedIndex < count ? visibleTheses[selectedIndex] : null;
  return {
    selectedIndex: active ? selectedIndex : -1,
    moveSelection,
    openSelected: active ? () => onOpen(active.id) : undefined,
  };
}

function useCockpitCommandGroups(params: {
  theses: readonly ThesisDetail[];
  glossary: readonly GlossaryTerm[];
  theme: "light" | "dark";
  setModal: (key: "cmd" | "create" | "ai", open: boolean) => void;
  toggleTheme: () => void;
  openThesis: (id: string) => void;
}) {
  const { theses, glossary, theme, setModal, toggleTheme, openThesis } = params;
  return useMemo(
    () =>
      buildCockpitCommandGroups({
        theses,
        glossary,
        theme,
        onOpenThesis: (item) => openThesis(item.id),
        onNewThesis: () => setModal("create", true),
        onOpenSettings: () => setModal("ai", true),
        onToggleTheme: toggleTheme,
      }),
    [theses, glossary, openThesis, setModal, theme, toggleTheme],
  );
}

function useByokPresence() {
  const [hasByok, setHasByok] = useState(false);
  useEffect(() => {
    setHasByok(Boolean(readByokConfig()));
  }, []);
  return { hasByok, setHasByok };
}

export function useCockpitState(
  initialTheses: ThesisDetail[],
  glossary: readonly GlossaryTerm[],
  initialView: CockpitViewState = DEFAULT_COCKPIT_VIEW,
) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const externalOverlayOpenRef = useRef(false);
  const collection = useCockpitCollection(initialTheses, initialView);
  const [modals, setModals] = useState({ cmd: false, create: false, ai: false });
  const byok = useByokPresence();
  const setModal = useCallback(
    (key: "cmd" | "create" | "ai", open: boolean) => setModals((p) => ({ ...p, [key]: open })),
    [],
  );
  const openThesis = useCallback((id: string) => router.push(`/thesis/${id}`), [router]);
  const resetKey = `${collection.filter}:${collection.query}`;
  const selection = useCardSelection(collection.visibleTheses, resetKey, openThesis);
  const cards = collection.viewMode === "cards";
  useCockpitShortcuts({
    disabled: modals.cmd || modals.create || modals.ai || collection.previewThesis !== null,
    pausedRef: externalOverlayOpenRef,
    onNewThesis: () => setModal("create", true),
    onToggleView: () => collection.setViewMode((v) => (v === "cards" ? "table" : "cards")),
    onToggleTheme: toggleTheme,
    onFocusSearch: () => searchInputRef.current?.focus(),
    onMoveSelection: cards ? selection.moveSelection : undefined,
    onOpenSelected: cards ? selection.openSelected : undefined,
  });
  const commandGroups = useCockpitCommandGroups({
    theses: collection.theses,
    glossary,
    theme,
    setModal,
    toggleTheme,
    openThesis,
  });
  return {
    ...collection,
    ...byok,
    router,
    searchInputRef,
    externalOverlayOpenRef,
    modals,
    setModal,
    selectedIndex: selection.selectedIndex,
    commandGroups,
  };
}
