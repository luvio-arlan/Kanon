"use client";

import {
  diagnoseThesis,
  type MarketQuoteSnapshot,
  type ResearchStepId,
  repriceWithQuotes,
  type SecSnapshot,
  type ThesisDetail,
  type ThesisDiagnosis,
  todayIsoUtc,
} from "@kanon/core";
import { useMemo } from "react";

export function useThesisDiagnosis(
  thesis: ThesisDetail,
  secSnapshot: SecSnapshot | null,
  quote: MarketQuoteSnapshot | null,
): ThesisDiagnosis {
  return useMemo(() => {
    const [priced = thesis] = repriceWithQuotes([thesis], { [thesis.ticker]: quote ?? undefined });
    return diagnoseThesis({ thesis: priced, secSnapshot, today: todayIsoUtc() });
  }, [thesis, secSnapshot, quote]);
}

export function countFindingsByStep(
  diagnosis: ThesisDiagnosis,
): Partial<Record<ResearchStepId, number>> {
  const counts: Partial<Record<ResearchStepId, number>> = {};
  for (const finding of diagnosis.findings) {
    counts[finding.step] = (counts[finding.step] ?? 0) + 1;
  }
  return counts;
}
