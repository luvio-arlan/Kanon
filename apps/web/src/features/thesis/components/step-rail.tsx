"use client";

import {
  calculateResearchReadiness,
  type MarketQuoteSnapshot,
  RESEARCH_STEP_META,
  type ResearchStepId,
  type ThesisDetail,
} from "@kanon/core";
import { cn, KANON_TAB_TRANSITION, SidebarSection, Tooltip } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { useMemo } from "react";
import { ValuationAnchorCard } from "./valuation-anchor";

export type StepId = ResearchStepId;

const VALUATION_STEP: StepId = 4;

function StepStatus({ complete, findings }: { complete: boolean; findings: number }) {
  if (findings > 0) {
    return (
      <span className="px-1.5 font-figure text-xs text-ink-muted tabular-nums">
        {findings}
        <span className="sr-only"> 项待核对</span>
      </span>
    );
  }
  if (!complete) return null;
  return <IconCheck size={15} stroke={1.5} className="mr-1 text-status-pass" />;
}

function StepChip({ step, active }: { step: StepId; active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-badge font-figure text-xs font-semibold tabular-nums transition-colors duration-300 ease-[var(--ease-kanon)]",
        active
          ? "bg-voice text-ink-inverse"
          : "bg-ink-primary/6 text-ink-secondary group-hover:bg-voice-soft group-hover:text-voice",
      )}
    >
      {step}
    </span>
  );
}

interface StepButtonProps {
  step: StepId;
  title: string;
  active: boolean;
  collapsed: boolean;
  complete: boolean;
  findings: number;
  layoutId: string;
  onSelect: (step: StepId) => void;
}

function StepButton(p: StepButtonProps) {
  return (
    <Tooltip content={p.collapsed ? p.title : undefined}>
      <button
        type="button"
        data-voice={p.step}
        aria-current={p.active ? "page" : undefined}
        aria-label={p.collapsed ? p.title : undefined}
        onClick={() => p.onSelect(p.step)}
        className={cn(
          "group relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-control text-left transition-colors duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-voice",
          p.collapsed ? "justify-center" : "px-3",
          p.active ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        {p.active ? (
          <motion.span
            layoutId={`${p.layoutId}-bg`}
            transition={KANON_TAB_TRANSITION}
            className="absolute inset-0 rounded-control bg-surface shadow-pill-active"
          />
        ) : (
          <span className="absolute inset-0 rounded-control transition-colors duration-150 ease-[var(--ease-kanon)] group-hover:bg-surface/55" />
        )}
        <span className="relative">
          <StepChip step={p.step} active={p.active} />
        </span>
        {p.collapsed ? null : (
          <>
            <span
              className={cn(
                "relative min-w-0 flex-1 truncate text-sm",
                p.active ? "font-semibold" : "font-medium",
              )}
            >
              {p.title}
            </span>
            <span className="relative">
              <StepStatus complete={p.complete} findings={p.findings} />
            </span>
          </>
        )}
      </button>
    </Tooltip>
  );
}

export function StepRail(p: {
  activeStep: StepId;
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot | null;
  collapsed?: boolean;
  layoutId?: string;
  openFindings?: Partial<Record<StepId, number>>;
  onSelect: (step: StepId) => void;
}) {
  const { thesis, collapsed = false, layoutId = "research-step-tab" } = p;
  const readiness = useMemo(() => calculateResearchReadiness(thesis), [thesis]);
  return (
    <div className="space-y-6">
      <SidebarSection
        title={`研究步骤 ${readiness.completedCount}/${readiness.totalSteps}`}
        collapsed={collapsed}
      >
        {RESEARCH_STEP_META.map((meta, index) => (
          <StepButton
            key={meta.step}
            step={meta.step}
            title={meta.title}
            active={p.activeStep === meta.step}
            collapsed={collapsed}
            complete={readiness.steps[index]?.complete ?? false}
            findings={p.openFindings?.[meta.step] ?? 0}
            layoutId={layoutId}
            onSelect={p.onSelect}
          />
        ))}
      </SidebarSection>
      {collapsed ? null : (
        <ValuationAnchorCard
          thesis={thesis}
          quote={p.quote}
          onSetScenarios={
            p.activeStep === VALUATION_STEP ? undefined : () => p.onSelect(VALUATION_STEP)
          }
        />
      )}
    </div>
  );
}
