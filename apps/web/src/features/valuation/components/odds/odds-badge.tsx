"use client";

import {
  describeMissingOdds,
  isUntouchedScenarioSet,
  MISSING_VALUE,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, RollingNumber } from "@kanon/ui";

const ZONE_META = {
  attractive: { label: "具吸引力", variant: "pass" as const },
  balanced: { label: "均衡", variant: "titanium" as const },
  stretched: { label: "偏紧", variant: "warn" as const },
};

export function OddsBadge({ summary }: { summary: ValuationScenarioSummary }) {
  if (isUntouchedScenarioSet(summary)) {
    return (
      <Badge variant="titanium" className="px-3.5 py-2 text-sm">
        先填写三情景假设
      </Badge>
    );
  }
  const zone = ZONE_META[summary.convictionZone];
  const missingReason = describeMissingOdds(summary);
  const ratio = summary.riskRewardRatio;
  return (
    <Badge variant={zone.variant} className="px-3.5 py-2 font-mono text-sm tabular-nums">
      <span>赔率</span>
      {missingReason === null && ratio !== null && ratio > 0 ? (
        <RollingNumber value={ratio} suffix="×" decimals={2} />
      ) : (
        <span title={missingReason ?? undefined}>{MISSING_VALUE}</span>
      )}
      <span>· {missingReason ?? zone.label}</span>
    </Badge>
  );
}
