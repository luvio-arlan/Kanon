import type { ValuationScenarioSummary } from "@kanon/core";

const ZONE_VARIANT = {
  attractive: "pass",
  balanced: "titanium",
  stretched: "warn",
} as const;

export function oddsBadgeVariant(zone: ValuationScenarioSummary["convictionZone"]) {
  return ZONE_VARIANT[zone];
}
