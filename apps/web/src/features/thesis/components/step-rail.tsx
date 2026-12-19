"use client";

import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  describeValuationGap,
  formatSummaryOdds,
  type ImpliedExpectations,
  MISSING_MARGIN_REASON,
  RESEARCH_STEP_META,
  type ResearchStepId,
  repriceValuationSummary,
  resolveThesisCurrency,
  type ThesisDetail,
  type ValuationScenarioSummary,
} from "@kanon/core";
import {
  currencyPrefix,
  formatMoney,
  ReadinessRing,
  RollingNumber,
  SidebarNavItem,
  SidebarSection,
} from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { NullableRollingNumber, ValuationGapText } from "@/shared/components/valuation-signals";

export type StepId = ResearchStepId;

function AnchorMetricRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-ink-muted">{label}</span>
      {value}
    </div>
  );
}

function AnchorHeadline({
  horizonYears,
  targetPrice,
  ratio,
  prefix,
}: {
  horizonYears: number;
  targetPrice: number;
  ratio: string;
  prefix: string;
}) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span className="font-medium">中性目标价</span>
        <span className="font-mono tabular-nums">{horizonYears}Y</span>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <RollingNumber
          value={targetPrice}
          prefix={prefix}
          decimals={1}
          className="text-2xl font-light tracking-[-0.035em] text-ink-primary"
        />
        <span className="font-mono text-xs font-semibold text-accent-coral tabular-nums">
          {ratio}
        </span>
      </div>
    </>
  );
}

function ValuationAnchorCard({ thesis, livePrice }: { thesis: ThesisDetail; livePrice?: number }) {
  const currency = resolveThesisCurrency({ ticker: thesis.ticker });
  const prefix = currencyPrefix(currency);
  const valuation = useMemo(
    () => repriceValuationSummary(thesis.valuation, livePrice),
    [thesis.valuation, livePrice],
  );
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  const ratio = formatSummaryOdds(valuation);

  return (
    <div className="kanon-surface-specular overflow-hidden rounded-control border border-hairline bg-surface p-3 shadow-card">
      <AnchorHeadline
        horizonYears={valuation.horizonYears}
        targetPrice={valuation.base.targetPrice}
        ratio={ratio}
        prefix={prefix}
      />
      <AnchorMetrics valuation={valuation} exp={exp} currency={currency} prefix={prefix} />
    </div>
  );
}

function AnchorMetrics({
  valuation,
  exp,
  currency,
  prefix,
}: {
  valuation: ValuationScenarioSummary;
  exp: ImpliedExpectations;
  currency: string;
  prefix: string;
}) {
  return (
    <div className="mt-2.5 space-y-1.5 border-t border-hairline pt-2 text-xs">
      <AnchorMetricRow
        label="当前参考"
        value={
          <span className="font-mono font-medium text-ink-primary tabular-nums">
            {formatMoney(valuation.currentPrice, currency, { maximumFractionDigits: 1 })}
          </span>
        }
      />
      <AnchorMetricRow
        label={describeValuationGap(exp.marginOfSafetyPct)?.label ?? "安全边际"}
        value={
          <ValuationGapText
            marginPct={exp.marginOfSafetyPct}
            decimals={0}
            label="never"
            className="font-medium text-ink-primary"
          />
        }
      />
      <HurdleEntryRow exp={exp} prefix={prefix} />
    </div>
  );
}

function HurdleEntryRow({ exp, prefix }: { exp: ImpliedExpectations; prefix: string }) {
  const hurdleCls = exp.isBelowHurdle15
    ? "font-mono font-semibold text-status-pass tabular-nums"
    : "font-mono text-ink-secondary tabular-nums";
  return (
    <AnchorMetricRow
      label="15% 安全买点"
      value={
        <span className={hurdleCls}>
          <NullableRollingNumber
            value={exp.hurdleEntry15}
            reason={MISSING_MARGIN_REASON}
            prefix={prefix}
            decimals={1}
          />
        </span>
      }
    />
  );
}

function StepProgressHeader({
  completedCount,
  scorePct,
}: {
  completedCount: number;
  scorePct: number;
}) {
  return (
    <div className="flex items-center justify-between px-1">
      <span className="font-mono text-xs text-ink-muted tabular-nums">
        进度 {completedCount} / 5
      </span>
      <ReadinessRing scorePct={scorePct} size={22} />
    </div>
  );
}

export function StepRail({
  activeStep,
  thesis,
  livePrice,
  collapsed = false,
  layoutId = "research-step-tab",
  onSelect,
}: {
  activeStep: StepId;
  thesis: ThesisDetail;
  livePrice?: number;
  collapsed?: boolean;
  layoutId?: string;
  onSelect: (step: StepId) => void;
}) {
  const readiness = useMemo(() => calculateResearchReadiness(thesis), [thesis]);

  return (
    <div className="space-y-3">
      {!collapsed ? (
        <StepProgressHeader
          completedCount={readiness.completedCount}
          scorePct={readiness.scorePct}
        />
      ) : null}
      <SidebarSection title="研究步骤" collapsed={collapsed}>
        {RESEARCH_STEP_META.map((step, idx) => (
          <SidebarNavItem
            key={step.step}
            label={step.title}
            code={step.code}
            active={activeStep === step.step}
            collapsed={collapsed}
            layoutId={layoutId}
            trailing={
              readiness.steps[idx]?.complete ? (
                <IconCheck size={14} stroke={1.5} className="text-status-pass" />
              ) : null
            }
            onClick={() => onSelect(step.step)}
          />
        ))}
      </SidebarSection>
      {!collapsed ? <ValuationAnchorCard thesis={thesis} livePrice={livePrice} /> : null}
    </div>
  );
}
