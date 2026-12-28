import { classifyMissingOdds, type ValuationScenarioSummary } from "@kanon/core";

const ZONE_VARIANT = {
  attractive: "pass",
  balanced: "titanium",
  stretched: "warn",
} as const;

const VARIANT_TEXT = {
  pass: "text-status-pass",
  titanium: "text-ink-secondary",
  warn: "text-status-warn",
} as const;

export function oddsBadgeVariant(summary: ValuationScenarioSummary) {
  const missing = classifyMissingOdds(summary);
  if (missing === "untouched") return "titanium" as const;
  return missing ? ("warn" as const) : ZONE_VARIANT[summary.convictionZone];
}

export function oddsTextTone(summary: ValuationScenarioSummary) {
  return VARIANT_TEXT[oddsBadgeVariant(summary)];
}
