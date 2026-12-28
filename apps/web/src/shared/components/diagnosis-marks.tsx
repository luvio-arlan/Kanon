"use client";

import type { DiagnosisDimensionReport, DiagnosisState, ThesisDiagnosis } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { diagnosisStateLabel, diagnosisStateTone } from "./diagnosis-state";

const STATE_BAR: Record<DiagnosisState, string> = {
  breach: "h-[3px] bg-status-fail",
  gap: "h-[3px] bg-status-warn",
  watch: "h-[3px] bg-ink-primary/45",
  clear: "h-px bg-strong",
  unknown: "h-0 border-t border-dashed border-strong",
};

function describeDimension(report: DiagnosisDimensionReport): string {
  if (report.findingCount > 0) {
    return `${report.label}：${diagnosisStateLabel(report.state)} ${report.findingCount} 项`;
  }
  const reason = report.state === "unknown" ? report.skipped[0]?.reason : undefined;
  return `${report.label}：${diagnosisStateLabel(report.state)}${reason ? `（${reason}）` : ""}`;
}

export function DiagnosisMarks({
  diagnosis,
  className,
}: {
  diagnosis: ThesisDiagnosis;
  className?: string;
}) {
  const summary = diagnosis.dimensions.map(describeDimension);
  return (
    <Tooltip
      content={
        <span className="block space-y-1 text-left">
          {summary.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </span>
      }
    >
      <span
        role="img"
        aria-label={`五维诊断。${summary.join("；")}`}
        className={cn("inline-flex items-end gap-1.5", className)}
      >
        {diagnosis.dimensions.map((d) => (
          <span key={d.dimension} aria-hidden="true" className="flex w-3.5 flex-col items-center">
            <span className={cn("text-xs leading-none", diagnosisStateTone(d.state))}>
              {d.label.slice(0, 1)}
            </span>
            <span className="mt-1.5 flex h-[3px] w-full items-center">
              <span className={cn("w-full rounded-pill", STATE_BAR[d.state])} />
            </span>
          </span>
        ))}
      </span>
    </Tooltip>
  );
}
