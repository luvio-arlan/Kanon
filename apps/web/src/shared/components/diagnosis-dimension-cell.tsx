"use client";

import type { DiagnosisDimensionReport, DiagnosisState } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { DIAGNOSIS_VOICE, diagnosisStateLabel, diagnosisStateTone } from "./diagnosis-state";

const STATE_DOT: Record<DiagnosisState, string> = {
  breach: "bg-voice",
  gap: "bg-voice",
  watch: "bg-voice",
  clear: "border border-strong",
  unknown: "border border-dashed border-strong",
};

export function DiagnosisDimensionCell({ report }: { report: DiagnosisDimensionReport }) {
  const skipped = report.skipped.map((s) => `${s.check}：${s.reason}`).join("；");
  return (
    <div
      data-voice={DIAGNOSIS_VOICE[report.dimension]}
      className="flex min-w-0 flex-col items-start gap-0.5 whitespace-nowrap py-2.5 @3xl:flex-row @3xl:items-center @3xl:gap-2"
    >
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-primary">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-pill", STATE_DOT[report.state])}
        />
        {report.label}
      </span>
      <Tooltip content={skipped ? `未检查：${skipped}` : undefined}>
        <span className={cn("text-xs tabular-nums", diagnosisStateTone(report.state))}>
          <span className="sr-only @lg:not-sr-only">{diagnosisStateLabel(report.state)}</span>
          {report.findingCount > 0 ? (
            <span className="font-figure @lg:ml-1">{report.findingCount}</span>
          ) : (
            <span aria-hidden="true" className="font-figure @lg:hidden">
              {report.state === "unknown" ? "—" : "0"}
            </span>
          )}
        </span>
      </Tooltip>
    </div>
  );
}
