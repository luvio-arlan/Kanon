"use client";

import type { IntakeCandidate } from "@kanon/core";
import { Badge, cn } from "@kanon/ui";
import {
  formatIntakeCandidateValue,
  INTAKE_BASIS_LABELS,
  INTAKE_METRIC_LABELS,
  INTAKE_STATUS_META,
} from "./intake-formatters";

export function IntakeCandidateRow(p: {
  candidate: IntakeCandidate;
  selected: boolean;
  onSelect: () => void;
}) {
  const cand = p.candidate;
  return (
    <button
      type="button"
      aria-pressed={p.selected}
      onClick={p.onSelect}
      className={cn(
        "block w-full cursor-pointer px-5 py-3 text-left transition-colors",
        p.selected ? "bg-titanium/70" : "hover:bg-canvas/60",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium text-ink-primary">
          {INTAKE_METRIC_LABELS[cand.metric]}
        </span>
        <span className="shrink-0 font-figure font-semibold text-ink-primary tabular-nums">
          {formatIntakeCandidateValue(cand)}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge variant="mono">{cand.period}</Badge>
        <Badge variant="default">{INTAKE_BASIS_LABELS[cand.basis]}</Badge>
        <Badge variant={INTAKE_STATUS_META[cand.status].variant}>
          {INTAKE_STATUS_META[cand.status].label}
        </Badge>
      </div>
      {cand.status === "ambiguous" && cand.reason ? (
        <p className="mt-1.5 text-xs leading-snug text-status-warn">{cand.reason}</p>
      ) : null}
    </button>
  );
}
