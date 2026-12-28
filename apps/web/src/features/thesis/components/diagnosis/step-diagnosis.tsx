"use client";

import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisDimensionReport,
  type DiagnosisFinding,
  type ThesisDiagnosis,
} from "@kanon/core";
import { cn, KANON_TRANSITION_FAST, Tooltip } from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { diagnosisStateLabel, diagnosisStateTone } from "@/shared/components/diagnosis-state";
import type { StepId } from "../step-rail";
import { FindingRow } from "./finding-row";

const DIMENSION_RULE: Record<DiagnosisDimensionReport["state"], string> = {
  breach: "bg-status-fail",
  gap: "bg-status-warn",
  watch: "bg-ink-primary/45",
  clear: "bg-hairline",
  unknown: "bg-hairline",
};

function DimensionCell({ report }: { report: DiagnosisDimensionReport }) {
  const skipped = report.skipped.map((s) => `${s.check}：${s.reason}`).join("；");
  return (
    <div className="relative min-w-0 flex-1">
      <span
        aria-hidden="true"
        className={cn("block h-0.5 w-full rounded-pill", DIMENSION_RULE[report.state])}
      />
      <div className="mt-2 flex flex-nowrap items-baseline gap-x-1.5 whitespace-nowrap text-xs">
        <span className="font-medium text-ink-primary">{report.label}</span>
        <Tooltip content={skipped ? `未检查：${skipped}` : undefined}>
          <span className={cn("tabular-nums", diagnosisStateTone(report.state))}>
            <span className="sr-only @3xl:not-sr-only">{diagnosisStateLabel(report.state)}</span>
            {report.findingCount > 0 ? (
              <span className="@3xl:ml-1">{report.findingCount}</span>
            ) : null}
          </span>
        </Tooltip>
      </div>
    </div>
  );
}

function resolveSummary(stepCount: number, total: number): string {
  if (total === 0) return "未发现冲突";
  if (stepCount === 0) return `本步未见异常，全档 ${total} 项`;
  return stepCount === total ? `本步 ${stepCount} 项` : `本步 ${stepCount} 项，全档 ${total} 项`;
}

function FindingList(p: {
  findings: readonly DiagnosisFinding[];
  activeStep: StepId;
  detailed: boolean;
  onAsk: (question: string) => void;
  onSelectStep: (step: StepId) => void;
}) {
  return (
    <ul className="divide-y divide-hairline">
      {p.findings.map((finding) => (
        <FindingRow
          key={finding.id}
          finding={finding}
          severityLabel={DIAGNOSIS_SEVERITY_LABEL[finding.severity]}
          detailed={p.detailed}
          onAsk={() => p.onAsk(finding.question)}
          onJump={finding.step === p.activeStep ? undefined : () => p.onSelectStep(finding.step)}
        />
      ))}
    </ul>
  );
}

function DiagnosisToggle(p: {
  expanded: boolean;
  stepCount: number;
  total: number;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={p.expanded}
      disabled={p.total === 0}
      onClick={p.onToggle}
      className="-mt-1 inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2.5 text-xs text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] pointer-coarse:min-h-10 hover:bg-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 disabled:cursor-default disabled:hover:bg-transparent"
    >
      <span className="hidden tabular-nums @3xl:inline">
        {resolveSummary(p.stepCount, p.total)}
      </span>
      <span className="@3xl:hidden">诊断</span>
      {p.total > 0 ? (
        <IconChevronDown
          size={13}
          stroke={1.5}
          className={cn(
            "transition-transform duration-200 ease-[var(--ease-kanon)]",
            p.expanded && "rotate-180",
          )}
        />
      ) : null}
    </button>
  );
}

export function StepDiagnosis(p: {
  diagnosis: ThesisDiagnosis;
  activeStep: StepId;
  onAsk: (question: string) => void;
  onSelectStep: (step: StepId) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { findings, dimensions } = p.diagnosis;
  const stepFindings = findings.filter((f) => f.step === p.activeStep);
  const visible = expanded ? findings : stepFindings;
  return (
    <section aria-label="五维诊断" className="no-print mb-8">
      <div className="flex items-start gap-3 @3xl:gap-5">
        {dimensions.map((report) => (
          <DimensionCell key={report.dimension} report={report} />
        ))}
        <DiagnosisToggle
          expanded={expanded}
          stepCount={stepFindings.length}
          total={findings.length}
          onToggle={() => setExpanded((v) => !v)}
        />
      </div>
      {visible.length > 0 ? (
        <motion.div
          key={expanded ? "all" : `step-${p.activeStep}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={KANON_TRANSITION_FAST}
          className="mt-3 border-y border-hairline"
        >
          <FindingList {...p} findings={visible} detailed={expanded} />
        </motion.div>
      ) : null}
    </section>
  );
}
