"use client";

import { motion } from "framer-motion";
import { cn } from "../../lib/cn";
import { KANON_SPRING } from "../../lib/motion";
import { Tooltip } from "../overlays/tooltip";

export interface ReadinessRingProps {
  scorePct: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  className?: string;
}

function RingGraphic(props: {
  size: number;
  strokeWidth: number;
  radius: number;
  scorePct: number;
  complete: boolean;
}) {
  const half = props.size / 2;
  return (
    <svg
      width={props.size}
      height={props.size}
      viewBox={`0 0 ${props.size} ${props.size}`}
      aria-hidden="true"
      className="-rotate-90 shrink-0"
    >
      <circle
        cx={half}
        cy={half}
        r={props.radius}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={props.strokeWidth}
      />
      {props.scorePct > 0 ? (
        <motion.circle
          cx={half}
          cy={half}
          r={props.radius}
          pathLength={100}
          fill="none"
          stroke={props.complete ? "var(--status-pass)" : "var(--ink-primary)"}
          strokeWidth={props.strokeWidth}
          strokeLinecap="round"
          strokeDasharray={100}
          initial={false}
          animate={{ strokeDashoffset: 100 - props.scorePct }}
          transition={KANON_SPRING}
        />
      ) : null}
    </svg>
  );
}

export function ReadinessRing({
  scorePct,
  size = 24,
  strokeWidth = 2,
  label,
  className,
}: ReadinessRingProps) {
  const clamped = Math.min(100, Math.max(0, scorePct));
  const radius = (size - strokeWidth) / 2;

  const accessibleLabel = label ?? `研究成熟度 ${clamped}%`;
  return (
    <Tooltip content={accessibleLabel}>
      <span
        role="img"
        aria-label={accessibleLabel}
        className={cn("inline-flex items-center gap-1.5", className)}
      >
        <RingGraphic
          size={size}
          strokeWidth={strokeWidth}
          radius={radius}
          scorePct={clamped}
          complete={clamped >= 85}
        />
        {label ? (
          <span className="font-figure text-xs text-ink-secondary tabular-nums">{label}</span>
        ) : null}
      </span>
    </Tooltip>
  );
}
