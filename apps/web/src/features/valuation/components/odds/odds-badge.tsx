"use client";

import {
  describeMissingOdds,
  isUntouchedScenarioSet,
  MISSING_VALUE,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, RollingNumber } from "@kanon/ui";
import { oddsBadgeVariant } from "@/shared/components/odds-tone";

const ZONE_LABEL = { attractive: "具吸引力", balanced: "均衡", stretched: "偏紧" } as const;

export function OddsBadge({ summary }: { summary: ValuationScenarioSummary }) {
  if (isUntouchedScenarioSet(summary)) {
    return (
      <Badge variant="titanium" className="px-3.5 py-2 text-sm">
        先填写三情景假设
      </Badge>
    );
  }
  const zone = summary.convictionZone;
  const missingReason = describeMissingOdds(summary);
  const ratio = summary.riskRewardRatio;
  return (
    <Badge
      variant={oddsBadgeVariant(summary)}
      className="px-3.5 py-2 font-figure text-sm tabular-nums"
    >
      <span>赔率</span>
      {missingReason === null && ratio !== null && ratio > 0 ? (
        <RollingNumber value={ratio} suffix="×" decimals={2} />
      ) : (
        <span>{MISSING_VALUE}</span>
      )}
      <span>· {missingReason ?? ZONE_LABEL[zone]}</span>
    </Badge>
  );
}
