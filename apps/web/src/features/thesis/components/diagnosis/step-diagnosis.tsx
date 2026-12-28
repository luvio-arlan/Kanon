"use client";

import { DIAGNOSIS_SEVERITY_LABEL, type DiagnosisFinding, type ThesisDiagnosis } from "@kanon/core";
import { cn, KANON_TRANSITION_FAST } from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { DiagnosisDimensionCell } from "@/shared/components/diagnosis-dimension-cell";
import type { StepId } from "../step-rail";
import { FindingRow } from "./finding-row";

function resolveSummary(stepCount: number, total: number): string {
  if (total === 0) return "未发现冲突";
  if (stepCount === 0) return `本步未见异常，全档 ${total} 项`;
  return stepCount === total ? `本步 ${stepCount} 项` : `本步 ${stepCount} 项，全档 ${total} 项`;
}

function FindingList(p: {
  findings: readonly DiagnosisFinding[];
  ticker: string;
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
          ticker={p.ticker}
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
      className="col-span-5 inline-flex min-h-9 shrink-0 justify-self-start cursor-pointer items-center gap-1.5 rounded-control px-2.5 text-xs text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] pointer-coarse:min-h-10 hover:bg-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 disabled:cursor-default disabled:hover:bg-transparent"
    >
      <span className="tabular-nums">{resolveSummary(p.stepCount, p.total)}</span>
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
  ticker: string;
  activeStep: StepId;
  onAsk: (question: string) => void;
  onSelectStep: (step: StepId) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { findings, dimensions } = p.diagnosis;
  const stepFindings = findings.filter((f) => f.step === p.activeStep);
  const visible = expanded ? findings : stepFindings;
  return (
    <section aria-label="五维诊断" className="no-print mb-10">
      <div className="grid grid-cols-5 items-center gap-1.5 @3xl:flex @3xl:gap-2.5">
        {dimensions.map((report) => (
          <DiagnosisDimensionCell key={report.dimension} report={report} />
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
          className="mt-3 rounded-card border border-hairline px-5"
        >
          <FindingList {...p} findings={visible} detailed={expanded} />
        </motion.div>
      ) : null}
    </section>
  );
}
