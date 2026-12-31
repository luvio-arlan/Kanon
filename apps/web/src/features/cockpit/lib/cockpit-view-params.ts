import type { CockpitFilter, CockpitSortBy, CockpitViewMode } from "../components/cockpit-header";

export interface CockpitViewState {
  viewMode: CockpitViewMode;
  filter: CockpitFilter;
  sortBy: CockpitSortBy;
  query: string;
}

export const DEFAULT_COCKPIT_VIEW: CockpitViewState = {
  viewMode: "score",
  filter: "all",
  sortBy: "index",
  query: "",
};

const MAX_QUERY_LENGTH = 80;

const VIEW_MODES: readonly CockpitViewMode[] = ["score", "table", "catalysts", "comps"];
const FILTERS: readonly CockpitFilter[] = ["all", "hurdle", "attractive", "attention", "archived"];
const SORTS: readonly CockpitSortBy[] = ["index", "odds", "cagr", "margin"];

type RawSearchParams = Record<string, string | string[] | undefined>;

function pickAllowed<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return allowed.find((item) => item === value) ?? fallback;
}

export function parseCockpitViewState(params: RawSearchParams): CockpitViewState {
  return {
    viewMode: pickAllowed(params.view, VIEW_MODES, DEFAULT_COCKPIT_VIEW.viewMode),
    filter: pickAllowed(params.filter, FILTERS, DEFAULT_COCKPIT_VIEW.filter),
    sortBy: pickAllowed(params.sort, SORTS, DEFAULT_COCKPIT_VIEW.sortBy),
    query:
      (Array.isArray(params.q) ? params.q[0] : params.q)?.trim().slice(0, MAX_QUERY_LENGTH) ?? "",
  };
}

export function buildCockpitViewSearch(state: CockpitViewState): string {
  const params = new URLSearchParams();
  if (state.viewMode !== DEFAULT_COCKPIT_VIEW.viewMode) params.set("view", state.viewMode);
  if (state.filter !== DEFAULT_COCKPIT_VIEW.filter) params.set("filter", state.filter);
  if (state.sortBy !== DEFAULT_COCKPIT_VIEW.sortBy) params.set("sort", state.sortBy);
  const query = state.query.trim();
  if (query) params.set("q", query.slice(0, MAX_QUERY_LENGTH));
  const search = params.toString();
  return search ? `?${search}` : "";
}
