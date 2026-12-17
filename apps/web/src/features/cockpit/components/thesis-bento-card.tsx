"use client";

import {
  calculateResearchReadiness,
  getResearchStepMeta,
  type Hypothesis,
  isStarterConviction,
  type MarketQuoteSnapshot,
  type ResearchReadiness,
  type ThesisDetail,
} from "@kanon/core";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  cn,
  KANON_CARD_HOVER,
  ReadinessRing,
  Tooltip,
} from "@kanon/ui";
import { IconArrowRight, IconArrowUpRight } from "@tabler/icons-react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { memo, useMemo } from "react";
import { ValuationAnchorPanel } from "./valuation-anchor-panel";

export interface ThesisBentoCardProps {
  thesis: ThesisDetail;
  liveQuote?: MarketQuoteSnapshot;
  onQuickInspect: (thesis: ThesisDetail) => void;
}

const SUBGRID = "row-span-4 grid grid-rows-subgrid";

const DOT_CLASS: Record<Hypothesis["status"], string> = {
  validated: "bg-status-pass",
  watching: "bg-status-warn",
  warning: "bg-status-fail",
  invalidated: "bg-status-fail",
};

function resolveNextStepHref(thesisId: string, readiness: ResearchReadiness) {
  const next = readiness.steps.find((s) => !s.complete);
  if (!next) return { href: `/thesis/${thesisId}`, label: "进入研究", isContinue: false };
  return {
    href: `/thesis/${thesisId}?step=${next.step}`,
    label: `继续 · ${getResearchStepMeta(next.step).short}`,
    isContinue: true,
  };
}

function CardIdentityHeader({
  thesis,
  readiness,
  targetHref,
}: {
  thesis: ThesisDetail;
  readiness: ResearchReadiness;
  targetHref: string;
}) {
  return (
    <div className="px-6 pb-4 pt-5">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-xs text-ink-muted">{thesis.sectorTag}</span>
        <ReadinessRing
          scorePct={readiness.scorePct}
          size={24}
          label={`${readiness.completedCount}/5`}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <Link
          href={targetHref}
          className="text-2xl font-semibold tracking-[-0.025em] text-ink-primary transition-colors hover:text-accent-coral"
        >
          {thesis.companyName}
        </Link>
        <span className="rounded-badge border border-hairline bg-titanium px-2.5 py-0.5 font-mono text-xs font-semibold tracking-[0.06em] text-ink-primary tabular-nums">
          {thesis.ticker}
        </span>
        {thesis.currentWeightPct > 0 ? (
          <span className="rounded-badge border border-hairline bg-muted/75 px-2 py-0.5 font-mono text-xs text-ink-secondary tabular-nums">
            仓位 {thesis.currentWeightPct}%
          </span>
        ) : null}
        {thesis.catalysts.some((c) => c.status === "upcoming") ? (
          <Badge variant="mono">
            催化 {thesis.catalysts.filter((c) => c.status === "upcoming").length}
          </Badge>
        ) : null}
        {thesis.status === "archived_veto" ? <Badge variant="fail">已归档</Badge> : null}
      </div>
    </div>
  );
}

function ThesisInsightExcerpt({ thesis }: { thesis: ThesisDetail }) {
  const written = isStarterConviction(thesis.convictionSummary)
    ? ""
    : thesis.convictionSummary.trim();
  const excerpt = written || thesis.hypotheses[0]?.title.trim();
  return (
    <div className="border-t border-hairline px-6 py-4">
      <p
        className={cn(
          "line-clamp-2 min-h-[2.84rem] border-l-2 border-strong/75 pl-3.5 text-sm leading-relaxed",
          excerpt ? "text-ink-secondary" : "text-ink-muted",
        )}
      >
        {excerpt || "尚未写下核心判断"}
      </p>
    </div>
  );
}

function HypothesisTooltipBody({ hypotheses }: { hypotheses: readonly Hypothesis[] }) {
  if (hypotheses.length === 0) {
    return (
      <span className="block px-3 py-2 text-xs text-ink-secondary">查看核心假设与速览校准</span>
    );
  }
  return (
    <div className="max-w-xs space-y-1.5 px-3 py-2.5">
      {hypotheses.slice(0, 4).map((h) => (
        <div key={h.id} className="flex items-start gap-2 text-xs">
          <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-pill", DOT_CLASS[h.status])} />
          <span className="line-clamp-1 text-ink-primary">{h.title}</span>
        </div>
      ))}
    </div>
  );
}

function HypothesisSignalButton({
  hypotheses,
  onClick,
}: {
  hypotheses: readonly Hypothesis[];
  onClick: () => void;
}) {
  const warnings = hypotheses.filter((h) => h.status === "warning").length;
  const validated = hypotheses.filter((h) => h.status === "validated").length;
  const label =
    hypotheses.length === 0
      ? "尚无核心假设"
      : warnings > 0
        ? `${warnings} 条证伪预警`
        : validated === hypotheses.length
          ? `${validated}/${hypotheses.length} 已验证`
          : `假设 ${validated}/${hypotheses.length}`;
  return (
    <Tooltip variant="glass" content={<HypothesisTooltipBody hypotheses={hypotheses} />}>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-sm transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/80"
      >
        <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
          {hypotheses.map((h) => (
            <span key={h.id} className={cn("h-2 w-2 rounded-pill", DOT_CLASS[h.status])} />
          ))}
        </span>
        <span
          className={cn(
            "truncate font-medium tabular-nums",
            warnings > 0 ? "text-status-fail" : "text-ink-secondary",
          )}
        >
          {label}
        </span>
      </button>
    </Tooltip>
  );
}

function CardActionFooter({
  thesis,
  readiness,
  onQuickInspect,
}: {
  thesis: ThesisDetail;
  readiness: ResearchReadiness;
  onQuickInspect: (thesis: ThesisDetail) => void;
}) {
  const next = resolveNextStepHref(thesis.id, readiness);
  return (
    <div className="flex items-center justify-between gap-2 border-t border-hairline bg-muted/25 px-5 py-3.5 sm:px-6">
      <HypothesisSignalButton
        hypotheses={thesis.hypotheses}
        onClick={() => onQuickInspect(thesis)}
      />
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="xs" onClick={() => onQuickInspect(thesis)}>
          速览
        </Button>
        <Link
          href={next.href}
          className={cn(buttonVariants({ variant: "titanium", size: "xs" }), "group/cta")}
        >
          <span>{next.label}</span>
          {next.isContinue ? (
            <IconArrowRight
              size={14}
              stroke={1.5}
              className="shrink-0 transition-transform duration-150 group-hover/cta:translate-x-0.5"
            />
          ) : (
            <IconArrowUpRight
              size={14}
              stroke={1.5}
              className="shrink-0 transition-transform duration-150 group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
            />
          )}
        </Link>
      </div>
    </div>
  );
}

export const ThesisBentoCard = memo(function ThesisBentoCard({
  thesis,
  liveQuote,
  onQuickInspect,
}: ThesisBentoCardProps) {
  const reducedMotion = useReducedMotion();
  const readiness = useMemo(() => calculateResearchReadiness(thesis), [thesis]);
  const next = resolveNextStepHref(thesis.id, readiness);
  return (
    <motion.article whileHover={reducedMotion ? undefined : KANON_CARD_HOVER} className={SUBGRID}>
      <Card interactive spotlight className={cn("group relative overflow-hidden", SUBGRID)}>
        <CardIdentityHeader thesis={thesis} readiness={readiness} targetHref={next.href} />
        <ValuationAnchorPanel
          ticker={thesis.ticker}
          valuation={thesis.valuation}
          priceHistory={thesis.priceHistory}
          liveQuote={liveQuote}
          modelMode={thesis.valuationModelMode}
          reviewHref={`/thesis/${thesis.id}?step=4`}
        />
        <ThesisInsightExcerpt thesis={thesis} />
        <CardActionFooter thesis={thesis} readiness={readiness} onQuickInspect={onQuickInspect} />
      </Card>
    </motion.article>
  );
});
