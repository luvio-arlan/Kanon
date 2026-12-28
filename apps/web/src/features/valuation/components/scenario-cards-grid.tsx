"use client";

import { MAX_VALUATION_EPS, type ValuationScenarioSummary } from "@kanon/core";
import type { CaseKey, CaseMap, CasePair } from "../lib/use-valuation-draft";
import { ScenarioEditorCard } from "./scenario-editor-card";

const PE_RANGE = { min: 6, max: 60, step: 1 };
const CASE_META = [
  { key: "bear" as const, label: "悲观", tone: "warn" as const },
  { key: "base" as const, label: "中性", tone: "pass" as const },
  { key: "bull" as const, label: "乐观", tone: "titanium" as const },
];

export function computeStableEpsRange(params: {
  latestSecEps: number | null;
  currentPrice: number;
  initialCases: CaseMap;
  committedCeiling?: number;
}) {
  const { latestSecEps, currentPrice, initialCases, committedCeiling = 0 } = params;
  const anchor =
    latestSecEps && Number.isFinite(latestSecEps) && latestSecEps > 0
      ? Math.min(MAX_VALUATION_EPS / 5, latestSecEps)
      : Math.max(0.5, initialCases.base.eps);
  const minInit = Math.min(initialCases.bear.eps, initialCases.base.eps, initialCases.bull.eps);
  const priceCeiling = Number.isFinite(currentPrice) && currentPrice > 0 ? currentPrice / 5 : 10;
  const maxInit = Math.max(
    initialCases.bear.eps,
    initialCases.base.eps,
    initialCases.bull.eps,
    committedCeiling,
    priceCeiling,
  );
  const min = Math.max(0.1, Number(Math.min(anchor * 0.2, minInit * 0.5).toFixed(1)));
  const rawMax = Math.max(10, Math.ceil(Math.max(anchor * 4.5, maxInit * 1.4)));
  const max = Math.min(MAX_VALUATION_EPS, Math.max(min + 5, rawMax));
  const step = max >= 200 ? 1 : max >= 40 ? 0.5 : 0.1;
  return { min, max, step };
}

export function ScenarioCardsGrid({
  cases,
  epsRange,
  summary,
  currency,
  onPatch,
}: {
  cases: CaseMap;
  epsRange: { min: number; max: number; step: number };
  summary: ValuationScenarioSummary;
  currency?: string;
  onPatch: (key: CaseKey, next: Partial<CasePair>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-3">
      {CASE_META.map((meta) => (
        <ScenarioEditorCard
          key={meta.key}
          label={`${meta.label} · ${Math.round(cases[meta.key].probability * 100)}%`}
          tone={meta.tone}
          eps={cases[meta.key].eps}
          peMultiple={cases[meta.key].peMultiple}
          epsRange={epsRange}
          peRange={PE_RANGE}
          result={summary[meta.key]}
          currency={currency}
          targetTestId={meta.key === "base" ? "kanon-scenario-base-target" : undefined}
          onChangeEps={(eps) => onPatch(meta.key, { eps })}
          onChangePe={(peMultiple) => onPatch(meta.key, { peMultiple })}
        />
      ))}
    </div>
  );
}
