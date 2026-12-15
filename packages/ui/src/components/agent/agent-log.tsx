"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { KANON_FLIP_SPRING } from "../../lib/motion";

export type AgentLogStepStatus = "pending" | "active" | "done";

const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

function FlipCheckMedallion({ reduce }: { reduce: boolean }) {
  return (
    <motion.span
      key="done"
      initial={reduce ? false : { rotateX: -95, scale: 0.72, opacity: 0 }}
      animate={{ rotateX: 0, scale: 1, opacity: 1 }}
      transition={KANON_FLIP_SPRING}
      className="flex h-5 w-5 items-center justify-center rounded-pill border border-status-pass/35 bg-status-pass-soft text-status-pass shadow-button"
    >
      <svg viewBox="0 0 14 14" aria-hidden="true" className="h-3 w-3">
        <path
          d="M3.1 7.3L5.7 9.9L10.9 4.3"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="kanon-check-draw"
        />
      </svg>
    </motion.span>
  );
}

function ActiveOrbitMedallion() {
  return (
    <span className="relative flex h-5 w-5 items-center justify-center rounded-pill border border-hairline bg-surface">
      <span className="kanon-spinner-orbit absolute inset-0 rounded-pill border-[1.5px] border-transparent border-t-accent-coral" />
      <span className="h-1.5 w-1.5 rounded-pill bg-accent-coral" />
    </span>
  );
}

function StepStatusNode(p: { status: AgentLogStepStatus; reduce: boolean; compact: boolean }) {
  return (
    <span
      className={cn(
        "relative flex h-5 w-5 shrink-0 items-center justify-center [perspective:280px]",
        p.compact ? "mt-1.5" : "mt-0.5",
      )}
    >
      {p.status === "done" ? (
        <FlipCheckMedallion reduce={p.reduce} />
      ) : p.status === "active" ? (
        <ActiveOrbitMedallion />
      ) : (
        <span className="h-2 w-2 rounded-pill border border-strong/75 bg-surface transition-colors duration-200" />
      )}
    </span>
  );
}

function TimelineRail(p: {
  last: boolean;
  status: AgentLogStepStatus;
  reduce: boolean;
  compact: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 flex w-5 flex-col items-center"
    >
      <StepStatusNode status={p.status} reduce={p.reduce} compact={p.compact} />
      {!p.last ? (
        <span className="relative my-1 w-px flex-1 overflow-hidden bg-hairline">
          <motion.span
            initial={false}
            animate={{ scaleY: p.status === "done" ? 1 : 0 }}
            transition={
              p.reduce ? { duration: 0 } : { duration: 0.28, ease: SOFT_EASE, delay: 0.06 }
            }
            className="absolute inset-0 origin-top bg-status-pass/45"
          />
        </span>
      ) : null}
    </span>
  );
}

export function AgentShimmerText({ children }: { children: string }) {
  return <span className="kanon-agent-shimmer-text font-medium">{children}</span>;
}

export function AgentLogList({ children, className }: { children: ReactNode; className?: string }) {
  return <ol className={cn("relative list-none", className)}>{children}</ol>;
}

export function AgentLogRow({
  first: _first,
  last,
  active,
  status,
  compact = false,
  className,
  children,
}: {
  first: boolean;
  last: boolean;
  active?: boolean;
  status?: AgentLogStepStatus;
  compact?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion() ?? false;
  const resolvedStatus: AgentLogStepStatus = status ?? (active ? "active" : "done");
  return (
    <li className={cn("relative pl-8", className)}>
      <TimelineRail last={last} status={resolvedStatus} reduce={reduce} compact={compact} />
      <div className={cn(compact ? (last ? "pb-0.5" : "pb-2.5") : last ? "pb-1" : "pb-4")}>
        {children}
      </div>
    </li>
  );
}
