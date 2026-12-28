"use client";

import type { DiagnosisDimensionReport } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { DIAGNOSIS_VOICE, diagnosisStateLabel, diagnosisStateTone } from "./diagnosis-state";

const STATE_FILL: Record<DiagnosisDimensionReport["state"], string> = {
  breach: "w-full",
  gap: "w-2/3",
  watch: "w-1/3",
  clear: "w-0",
  unknown: "w-0",
};

export function DiagnosisDimensionCell({ report }: { report: DiagnosisDimensionReport }) {
  const skipped = report.skipped.map((s) => `${s.check}：${s.reason}`).join("；");
  return (
    <div
      data-voice={DIAGNOSIS_VOICE[report.dimension]}
      className="min-w-0 rounded-panel bg-voice-soft px-2.5 py-3 @3xl:flex-1 @3xl:px-4"
    >
      <div className="flex flex-col whitespace-nowrap @lg:flex-row @lg:items-baseline @lg:justify-between @lg:gap-2">
        <span className="text-sm font-semibold text-voice">{report.label}</span>
        <Tooltip content={skipped ? `未检查：${skipped}` : undefined}>
          <span className={cn("text-xs tabular-nums", diagnosisStateTone(report.state))}>
            <span className="sr-only @5xl:not-sr-only">{diagnosisStateLabel(report.state)}</span>
            {report.findingCount > 0 ? (
              <span className="font-figure font-semibold @5xl:ml-1.5">{report.findingCount}</span>
            ) : (
              <span aria-hidden="true" className="font-figure @5xl:hidden">
                {report.state === "unknown" ? "—" : "0"}
              </span>
            )}
          </span>
        </Tooltip>
      </div>
      <span
        aria-hidden="true"
        className="mt-2.5 block h-1 overflow-hidden rounded-pill bg-surface/70"
      >
        <span
          className={cn(
            "block h-full rounded-pill bg-voice transition-[width] duration-700 ease-[var(--ease-kanon)]",
            STATE_FILL[report.state],
          )}
        />
      </span>
    </div>
  );
}
