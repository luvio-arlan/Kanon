import type { ValuationScenarioSummary } from "@kanon/core";

const ZONE_VARIANT = {
  attractive: "pass",
  balanced: "titanium",
  stretched: "warn",
} as const;

export function oddsBadgeVariant(zone: ValuationScenarioSummary["convictionZone"]) {
  return ZONE_VARIANT[zone];
}

const ZONE_TEXT = {
  attractive: "text-status-pass",
  balanced: "text-ink-secondary",
  stretched: "text-status-warn",
} as const;

export function oddsTextTone(zone: ValuationScenarioSummary["convictionZone"]) {
  return ZONE_TEXT[zone];
}
