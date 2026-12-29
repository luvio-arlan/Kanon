"use client";

import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  classifyMissingOdds,
  formatPct,
  formatSummaryOdds,
  formatWeightPct,
  isUntouchedScenarioSet,
  type MarketQuoteSnapshot,
  MISSING_ODDS_LABEL,
  MISSING_VALUE,
  type ResearchReadiness,
  resolveThesisCurrency,
  type ScenarioAxis,
  shortCompanyName,
  type ThesisDetail,
  type ThesisDiagnosis,
} from "@kanon/core";
import { Button, cn, currencyPrefix, ReadinessRing, RollingNumber } from "@kanon/ui";
import Link from "next/link";
import { type CSSProperties, memo } from "react";
import {
  CompanyIdentityMark,
  CompanyIdentityName,
} from "@/shared/components/company/company-identity";
import { DiagnosisMarks } from "@/shared/components/diagnosis-marks";
import { ScoreRange } from "./score-range";

export const SCORE_GRID =
  "@4xl:grid @4xl:grid-cols-[216px_minmax(0,1fr)_72px_72px_104px_56px_60px] @4xl:gap-x-4 @6xl:grid-cols-[264px_minmax(0,1fr)_80px_80px_112px_56px_60px]";

function resolveEntryHref(thesisId: string, readiness: ResearchReadiness): string {
  const next = readiness.steps.find((s) => !s.complete);
  return next ? `/thesis/${thesisId}?step=${next.step}` : `/thesis/${thesisId}`;
}

const FLAT_CHANGE_PCT = 0.05;

function changeTone(changePct: number): string {
  if (Math.abs(changePct) < FLAT_CHANGE_PCT) return "text-ink-muted";
  return changePct < 0 ? "text-status-fail" : "text-status-pass";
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
        <span className={changeTone(change)}>{formatPct(change, 1, { signed: true })}</span>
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
      <CompanyIdentityMark thesisId={thesis.id} ticker={thesis.ticker} size={40} />
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <Link
            href={p.href}
            className="kanon-touch-exempt truncate text-base font-semibold tracking-[-0.015em] text-ink-primary after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-control focus-visible:after:ring-[1.5px] focus-visible:after:ring-accent-coral/70"
          >
            <CompanyIdentityName thesisId={thesis.id}>
              {shortCompanyName(thesis.companyName)}
            </CompanyIdentityName>
          </Link>
          {thesis.currentWeightPct > 0 ? (
            <span className="shrink-0 font-figure text-xs text-ink-muted tabular-nums">
              仓位 {formatWeightPct(thesis.currentWeightPct)}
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

interface MetricNote {
  text: string;
  tone: string;
}

function MetricCell(p: { label: string; value: string; note?: MetricNote; tone: string }) {
  return (
    <div className="relative self-start whitespace-nowrap @4xl:self-center @4xl:text-right">
      <div className="text-xs text-ink-muted @4xl:hidden">{p.label}</div>
      <div className={cn("font-figure text-sm font-medium tabular-nums", p.tone)}>{p.value}</div>
      {p.note ? (
        <div className={cn("text-xs @4xl:absolute @4xl:right-0 @4xl:top-full", p.note.tone)}>
          {p.note.text}
        </div>
      ) : null}
    </div>
  );
}

function describeOddsNote(valuation: ThesisDetail["valuation"]): MetricNote | undefined {
  const missing = classifyMissingOdds(valuation);
  if (missing === "untouched") return undefined;
  if (missing) return { text: MISSING_ODDS_LABEL[missing], tone: "text-status-warn" };
  return calculateImpliedExpectations({ summary: valuation }).isBelowHurdle15
    ? { text: "买点内", tone: "text-status-pass" }
    : undefined;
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

function oddsValueTone(valuation: ThesisDetail["valuation"]): string {
  return valuation.convictionZone === "stretched" ? "text-status-warn" : "text-ink-primary";
}

function MetricCells({ thesis }: { thesis: ThesisDetail }) {
  const { valuation } = thesis;
  const unset = isUntouchedScenarioSet(valuation);
  const cagr = valuation.base.cagrPct;
  const odds = formatSummaryOdds(valuation);
  return (
    <>
      <MetricCell
        label="中性年化"
        value={unset ? MISSING_VALUE : formatPct(cagr, 1, { signed: true })}
        tone={unset ? "text-ink-muted" : cagr < 0 ? "text-status-fail" : "text-ink-primary"}
      />
      <MetricCell
        label="赔率"
        value={odds}
        note={describeOddsNote(valuation)}
        tone={odds === MISSING_VALUE ? "text-ink-muted" : oddsValueTone(valuation)}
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
        "kanon-voice group/row relative px-3 py-5 transition-colors duration-150 ease-[var(--ease-kanon)] [--score-row:var(--bg-surface)] hover:bg-muted/60 hover:[--score-row:color-mix(in_srgb,var(--bg-muted)_60%,var(--bg-surface))] @4xl:min-h-24 @4xl:py-0",
        SCORE_GRID,
        p.selected &&
          "bg-muted/80 [--score-row:color-mix(in_srgb,var(--bg-muted)_80%,var(--bg-surface))] ring-[1.5px] ring-inset ring-accent-coral/75",
      )}
    >
      <IdentityCell
        thesis={thesis}
        quote={p.quote}
        currency={currency}
        href={resolveEntryHref(thesis.id, readiness)}
      />
      <ScoreRange valuation={thesis.valuation} axis={p.axis} currency={currency} />
      <div className="mt-1 flex items-start justify-between gap-3 @4xl:contents">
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
