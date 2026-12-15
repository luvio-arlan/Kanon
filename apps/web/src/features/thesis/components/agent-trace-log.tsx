"use client";

import type { AgentTraceStep } from "@kanon/core";
import {
  AgentLogList,
  AgentLogRow,
  type AgentLogStepStatus,
  AgentShimmerText,
  AgentThinking,
  ComposerLoader,
  cn,
  KANON_TAB_TRANSITION,
  KANON_TRANSITION_FAST,
} from "@kanon/ui";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { type AuditStageItem, buildAuditStages } from "./agent/agent-stage-model";

const REVEAL_STEP_MS = 165;

function useSequentialDoneReveal(targetDone: number, running: boolean): number {
  const reduce = useReducedMotion() ?? false;
  const [revealed, setRevealed] = useState(0);

  useEffect(() => {
    if (!running || reduce || targetDone === 0) {
      setRevealed(targetDone);
      return;
    }
    if (revealed >= targetDone) return;
    const id = window.setTimeout(
      () => setRevealed((prev) => Math.min(targetDone, prev + 1)),
      REVEAL_STEP_MS,
    );
    return () => window.clearTimeout(id);
  }, [targetDone, running, reduce, revealed]);

  return !running || reduce ? targetDone : Math.min(revealed, targetDone);
}

function resolveDisplayStatus(
  idx: number,
  revealedDone: number,
  running: boolean,
  rawStatus: AgentLogStepStatus,
): AgentLogStepStatus {
  if (!running) return rawStatus;
  if (idx < revealedDone) return "done";
  return idx === revealedDone ? "active" : "pending";
}

function LiveStageRow(p: { stage: AuditStageItem; status: AgentLogStepStatus; reduce: boolean }) {
  const isActive = p.status === "active";
  const isDone = p.status === "done";
  return (
    <div className="relative -ml-2.5 flex items-center gap-2.5 rounded-item px-2.5 py-1.5 text-sm">
      {isActive ? (
        <motion.span
          layoutId={p.reduce ? undefined : "kanon-agent-active-stage"}
          transition={KANON_TAB_TRANSITION}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-item border border-hairline/80 bg-muted/55"
        />
      ) : null}
      <span
        className={cn(
          "relative font-mono text-xs tabular-nums transition-colors duration-200",
          isDone ? "text-status-pass/80" : isActive ? "text-accent-coral" : "text-ink-muted/65",
        )}
      >
        {p.stage.code}
      </span>
      <span
        className={cn(
          "relative min-w-0 flex-1 truncate transition-colors duration-200",
          isDone
            ? "font-medium text-ink-secondary"
            : isActive
              ? "font-medium text-ink-primary"
              : "text-ink-muted/75",
        )}
      >
        {isActive ? <AgentShimmerText>{p.stage.title}</AgentShimmerText> : p.stage.title}
      </span>
    </div>
  );
}

function LiveAuditCard(p: { stages: readonly AuditStageItem[]; revealedDone: number }) {
  const reduce = useReducedMotion() ?? false;
  const total = p.stages.length;
  const pct = Math.round((p.revealedDone / Math.max(1, total)) * 100);
  return (
    <ComposerLoader active radius={14}>
      <div className="kanon-surface-specular rounded-panel border border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <AgentThinking variant="wave" label="投委会深度审计中" />
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {p.revealedDone} / {total}
          </span>
        </div>
        <div className="mt-3.5 mb-5 h-0.5 w-full overflow-hidden rounded-pill bg-hairline">
          <div
            className="h-full rounded-pill bg-accent-coral/80 transition-[width] duration-300 ease-[var(--ease-kanon)] motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>
        <AgentLogList>
          {p.stages.map((stage, idx) => {
            const status = resolveDisplayStatus(idx, p.revealedDone, true, stage.status);
            return (
              <AgentLogRow
                key={stage.id}
                first={idx === 0}
                last={idx === p.stages.length - 1}
                status={status}
                compact
              >
                <LiveStageRow stage={stage} status={status} reduce={reduce} />
              </AgentLogRow>
            );
          })}
        </AgentLogList>
      </div>
    </ComposerLoader>
  );
}

function CompletedStageList({ stages }: { stages: readonly AuditStageItem[] }) {
  return (
    <AgentLogList>
      {stages.map((stage, idx) => (
        <AgentLogRow
          key={stage.id}
          first={idx === 0}
          last={idx === stages.length - 1}
          status={stage.status}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-mono text-xs text-ink-muted tabular-nums">{stage.code}</span>
              <span className="font-medium text-ink-primary">{stage.title}</span>
            </div>
            {stage.summary ? (
              <p className="text-xs leading-[1.7] text-ink-secondary">{stage.summary}</p>
            ) : null}
          </div>
        </AgentLogRow>
      ))}
    </AgentLogList>
  );
}

function TraceDisclosureHeader(p: { doneCount: number; expanded: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={p.onToggle}
      aria-expanded={p.expanded}
      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/35"
    >
      <span className="inline-flex items-center gap-2.5 text-xs font-medium text-ink-primary">
        <span className="flex h-4 w-4 items-center justify-center rounded-pill bg-status-pass-soft text-status-pass">
          <IconCheck size={11} stroke={1.5} />
        </span>
        <span>审计核验轨迹</span>
        <span className="font-mono text-ink-muted tabular-nums">{p.doneCount} 步</span>
      </span>
      <IconChevronDown
        size={15}
        stroke={1.5}
        className={cn(
          "text-ink-muted transition-transform duration-200 ease-[var(--ease-kanon)]",
          p.expanded && "rotate-180",
        )}
      />
    </button>
  );
}

export function AgentTraceLogSection({
  traces,
  running,
  hasPartial = false,
  hasBriefing = false,
  collapsedByDefault = false,
}: {
  traces: readonly AgentTraceStep[];
  running: boolean;
  hasPartial?: boolean;
  hasBriefing?: boolean;
  collapsedByDefault?: boolean;
}) {
  const [expanded, setExpanded] = useState(!collapsedByDefault);
  const stages = useMemo(
    () => buildAuditStages({ traces, running, hasPartial, hasBriefing }),
    [traces, running, hasPartial, hasBriefing],
  );
  const doneCount = stages.filter((s) => s.status === "done").length;
  const revealedDone = useSequentialDoneReveal(doneCount, running);

  if (running) return <LiveAuditCard stages={stages} revealedDone={revealedDone} />;

  return (
    <div className="kanon-surface-specular overflow-hidden rounded-panel border border-hairline bg-surface">
      <TraceDisclosureHeader
        doneCount={doneCount}
        expanded={expanded}
        onToggle={() => setExpanded((v) => !v)}
      />
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={KANON_TRANSITION_FAST}
            className="overflow-hidden border-t border-hairline"
          >
            <div className="px-5 py-4">
              <CompletedStageList stages={stages} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
