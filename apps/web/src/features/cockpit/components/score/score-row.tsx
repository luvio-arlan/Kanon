"use client";

import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  formatPct,
  formatSummaryOdds,
  type MarketQuoteSnapshot,
  type ResearchReadiness,
  resolveThesisCurrency,
  type ScenarioAxis,
  type ThesisDetail,
  type ThesisDiagnosis,
} from "@kanon/core";
import { Button, cn, currencyPrefix, ReadinessRing, RollingNumber } from "@kanon/ui";
import Link from "next/link";
import { type CSSProperties, memo } from "react";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { DiagnosisMarks } from "@/shared/components/diagnosis-marks";
import { ScoreRange } from "./score-range";

export const SCORE_GRID =
  "@4xl:grid @4xl:grid-cols-[216px_minmax(0,1fr)_72px_72px_104px_56px_60px] @4xl:gap-x-4";

function resolveEntryHref(thesisId: string, readiness: ResearchReadiness): string {
  const next = readiness.steps.find((s) => !s.complete);
  return next ? `/thesis/${thesisId}?step=${next.step}` : `/thesis/${thesisId}`;
}

function QuoteLine({
  thesis,
  quote,
  currency,
}: {
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot;
  currency: string;
}) {
  const change = quote?.regularChangePct ?? null;
  return (
    <div className="mt-0.5 flex h-5 items-center gap-2 whitespace-nowrap font-figure text-xs text-ink-muted tabular-nums">
      <span className="font-mono">{thesis.ticker}</span>
      <RollingNumber
        value={thesis.valuation.currentPrice}
        prefix={currencyPrefix(currency)}
        decimals={2}
        className="text-ink-secondary"
      />
      {change !== null ? (
        <span className={change < 0 ? "text-status-fail" : "text-status-pass"}>
          {change > 0 ? "+" : ""}
          {formatPct(change)}
        </span>
      ) : null}
    </div>
  );
}

function IdentityCell(p: {
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot;
  currency: string;
  href: string;
}) {
  const { thesis } = p;
  return (
    <div className="flex min-w-0 items-center gap-3 self-center">
      <CompanyMark ticker={thesis.ticker} size={40} />
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <Link
            href={p.href}
            className="kanon-touch-exempt truncate text-base font-semibold tracking-[-0.015em] text-ink-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-control focus-visible:after:ring-[1.5px] focus-visible:after:ring-accent-coral/70"
          >
            {thesis.companyName}
          </Link>
          {thesis.currentWeightPct > 0 ? (
            <span className="shrink-0 font-figure text-xs text-ink-muted tabular-nums">
              仓位 {formatPct(thesis.currentWeightPct, 0)}
            </span>
          ) : null}
          {thesis.status === "archived_veto" ? (
            <span className="shrink-0 text-xs text-ink-muted">已归档</span>
          ) : null}
        </div>
        <QuoteLine thesis={thesis} quote={p.quote} currency={p.currency} />
      </div>
    </div>
  );
}

function MetricCell(p: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="self-center whitespace-nowrap @4xl:text-right">
      <div className="text-xs text-ink-muted @4xl:hidden">{p.label}</div>
      <div className={cn("font-figure text-sm font-medium tabular-nums", p.tone)}>{p.value}</div>
      {p.note ? <div className="mt-0.5 text-xs text-status-pass">{p.note}</div> : null}
    </div>
  );
}

export interface ScoreRowProps {
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot;
  axis: ScenarioAxis;
  diagnosis?: ThesisDiagnosis;
  voice: number;
  selected: boolean;
  onQuickInspect: (thesis: ThesisDetail) => void;
}

function MetricCells({ thesis }: { thesis: ThesisDetail }) {
  const { valuation } = thesis;
  const expectations = calculateImpliedExpectations({ summary: valuation });
  return (
    <>
      <MetricCell
        label="中性年化"
        value={`${valuation.base.cagrPct > 0 ? "+" : ""}${formatPct(valuation.base.cagrPct)}`}
        tone={valuation.base.cagrPct < 0 ? "text-status-fail" : "text-ink-primary"}
      />
      <MetricCell
        label="赔率"
        value={formatSummaryOdds(valuation)}
        note={expectations.isBelowHurdle15 ? "买点内" : undefined}
        tone={valuation.convictionZone === "stretched" ? "text-status-warn" : "text-ink-primary"}
      />
    </>
  );
}

export const ScoreRow = memo(function ScoreRow(p: ScoreRowProps) {
  const { thesis } = p;
  const readiness = calculateResearchReadiness(thesis);
  const currency = resolveThesisCurrency({
    ticker: thesis.ticker,
    liveQuoteCurrency: p.quote?.currency,
  });
  return (
    <li
      style={{ "--voice": p.voice } as CSSProperties}
      className={cn(
        "kanon-voice group/row relative px-3 py-5 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/60 @4xl:min-h-[96px] @4xl:py-0",
        SCORE_GRID,
        p.selected && "bg-muted/80 ring-[1.5px] ring-inset ring-accent-coral/75",
      )}
    >
      <IdentityCell
        thesis={thesis}
        quote={p.quote}
        currency={currency}
        href={resolveEntryHref(thesis.id, readiness)}
      />
      <ScoreRange valuation={thesis.valuation} axis={p.axis} currency={currency} />
      <div className="flex items-end justify-between gap-3 @4xl:contents">
        <MetricCells thesis={thesis} />
        <div className="relative z-10 self-center justify-self-end">
          {p.diagnosis ? <DiagnosisMarks diagnosis={p.diagnosis} /> : null}
        </div>
        <div className="relative z-10 self-center justify-self-end">
          <ReadinessRing
            scorePct={readiness.scorePct}
            size={16}
            label={`${readiness.completedCount}/5`}
          />
        </div>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => p.onQuickInspect(thesis)}
          className="relative z-10 self-center justify-self-end"
        >
          速览
        </Button>
      </div>
    </li>
  );
});
