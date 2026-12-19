"use client";

import { useEffect } from "react";
import { rememberCockpitSearch } from "@/shared/lib/cockpit-return";
import { buildCockpitViewSearch, type CockpitViewState } from "./cockpit-view-params";

export function useCockpitUrlSync({ viewMode, filter, sortBy, query }: CockpitViewState) {
  useEffect(() => {
    const nextSearch = buildCockpitViewSearch({ viewMode, filter, sortBy, query });
    rememberCockpitSearch(nextSearch);
    if (window.location.search === nextSearch) return;
    const url = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", url);
  }, [viewMode, filter, sortBy, query]);
}
