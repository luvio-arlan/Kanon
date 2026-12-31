import {
  calculateImpliedExpectations,
  comparableOdds,
  compareOddsDesc,
  isAttractiveOdds,
  isInBuyZone,
  isUntouchedScenarioSet,
  type ThesisDetail,
} from "@kanon/core";
import type {
  CockpitFilter,
  CockpitFilterCounts,
  CockpitSortBy,
} from "../../components/cockpit-header";
import { matchesInitials } from "./company-initials";

export function normalizeTickerText(text: string): string {
  return text.toUpperCase().replace(/[\s./_-]/g, "");
}

function searchableText(t: ThesisDetail): string {
  const bf = t.businessFilter;
  return [
    t.ticker,
    t.companyName,
    t.sectorTag,
    bf.notes,
    bf.consensusView,
    bf.variantPerception,
    bf.keyDebate,
    ...t.hypotheses.flatMap((h) => [h.title, h.metricLabel, h.note]),
  ]
    .join("\n")
    .toLowerCase();
}

export function matchesQuery(thesis: ThesisDetail, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tickerQuery = normalizeTickerText(q);
  if (tickerQuery && normalizeTickerText(thesis.ticker).includes(tickerQuery)) return true;
  return searchableText(thesis).includes(q) || matchesInitials(thesis, q);
}

export function matchesFilter(thesis: ThesisDetail, filter: CockpitFilter, query: string): boolean {
  if (!matchesQuery(thesis, query)) return false;
  if (filter === "archived") return thesis.status === "archived_veto";
  if (thesis.status === "archived_veto") return false;
  if (filter === "hurdle") return isInBuyZone(thesis);
  if (filter === "attractive") return isAttractiveOdds(thesis.valuation);
  if (filter === "attention") return thesis.hypotheses.some((h) => h.status === "warning");
  return true;
}

export function computeFilterCounts(
  theses: readonly ThesisDetail[],
  query: string,
): CockpitFilterCounts {
  let all = 0;
  let attractive = 0;
  let hurdle = 0;
  let attention = 0;
  let archived = 0;
  for (const t of theses) {
    if (!matchesQuery(t, query)) continue;
    if (t.status === "archived_veto") {
      archived += 1;
      continue;
    }
    all += 1;
    if (isInBuyZone(t)) hurdle++;
    if (isAttractiveOdds(t.valuation)) attractive += 1;
    if (t.hypotheses.some((h) => h.status === "warning")) attention += 1;
  }
  return { all, hurdle, attractive, attention, archived };
}

export function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

export function baseCagrOf(thesis: ThesisDetail): number | null {
  return isUntouchedScenarioSet(thesis.valuation) ? null : thesis.valuation.base.cagrPct;
}

export function sortTheses(items: readonly ThesisDetail[], sortBy: CockpitSortBy): ThesisDetail[] {
  const copy = [...items];
  if (sortBy === "odds") {
    return copy.sort((a, b) =>
      compareOddsDesc(comparableOdds(a.valuation), comparableOdds(b.valuation)),
    );
  }
  if (sortBy === "cagr") {
    return copy.sort((a, b) => compareNullableDesc(baseCagrOf(a), baseCagrOf(b)));
  }
  if (sortBy === "margin") {
    const margins = new Map(
      copy.map((t) => [
        t.id,
        calculateImpliedExpectations({ summary: t.valuation }).marginOfSafetyPct,
      ]),
    );
    return copy.sort((a, b) =>
      compareNullableDesc(margins.get(a.id) ?? null, margins.get(b.id) ?? null),
    );
  }
  return copy.sort((a, b) => Number(a.indexLabel) - Number(b.indexLabel));
}

export function stepSelectedId(
  ids: readonly string[],
  currentId: string | null,
  delta: -1 | 1,
): string | null {
  if (ids.length === 0) return null;
  const cur = currentId === null ? -1 : ids.indexOf(currentId);
  if (cur < 0) return delta > 0 ? (ids[0] ?? null) : (ids[ids.length - 1] ?? null);
  return ids[(cur + delta + ids.length) % ids.length] ?? null;
}
