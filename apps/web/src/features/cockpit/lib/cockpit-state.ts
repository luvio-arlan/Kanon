"use client";

import type { GlossaryTerm, ThesisDetail } from "@kanon/core";
import { moveRoom, useTheme } from "@kanon/ui";
import { useRouter } from "next/navigation";
import { type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import type { CockpitFilter, CockpitSortBy, CockpitViewMode } from "../components/cockpit-header";
import { buildCockpitCommandGroups } from "../data/command-actions";
import { type CockpitViewState, DEFAULT_COCKPIT_VIEW } from "./cockpit-view-params";
import {
  computeFilterCounts,
  matchesFilter,
  sortTheses,
  stepSelectedId,
} from "./sorting/cockpit-collection";
import { useCockpitShortcuts } from "./use-cockpit-shortcuts";
import { useCockpitUrlSync } from "./use-cockpit-url-sync";
import { usePricedTheses } from "./use-priced-theses";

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
  const [query, setQuery] = useState(initialView.query);
  const [viewMode, showViewMode] = useState<CockpitViewMode>(initialView.viewMode);
  const setViewMode = useCallback(
    (next: SetStateAction<CockpitViewMode>) => moveRoom("room-dissolve", () => showViewMode(next)),
    [],
  );
  useCockpitUrlSync({ viewMode, filter, sortBy, query });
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
  const [state, setState] = useState<{ key: string; id: string | null }>({
    key: resetKey,
    id: null,
  });
  const ids = visibleTheses.map((t) => t.id);
  const idsKey = ids.join(",");
  const selectedId = state.key === resetKey ? state.id : null;
  const moveSelection = useCallback(
    (delta: -1 | 1) => {
      const list = idsKey ? idsKey.split(",") : [];
      setState((prev) => ({
        key: resetKey,
        id: stepSelectedId(list, prev.key === resetKey ? prev.id : null, delta),
      }));
    },
    [idsKey, resetKey],
  );
  const selectedIndex = selectedId === null ? -1 : ids.indexOf(selectedId);
  return {
    selectedIndex,
    moveSelection,
    openSelected: selectedIndex >= 0 && selectedId ? () => onOpen(selectedId) : undefined,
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
  const inScore = collection.viewMode === "score";
  useCockpitShortcuts({
    disabled: modals.cmd || modals.create || modals.ai || collection.previewThesis !== null,
    pausedRef: externalOverlayOpenRef,
    onNewThesis: () => setModal("create", true),
    onToggleView: () => collection.setViewMode((v) => (v === "score" ? "table" : "score")),
    onToggleTheme: toggleTheme,
    onFocusSearch: () => searchInputRef.current?.focus(),
    onMoveSelection: inScore ? selection.moveSelection : undefined,
    onOpenSelected: inScore ? selection.openSelected : undefined,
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
