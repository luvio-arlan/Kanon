"use client";

import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  formatPct,
  formatSummaryOdds,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import { Badge, Button, buttonVariants, cn, formatMoney, ReadinessRing } from "@kanon/ui";
import { IconArrowUpRight, IconCheck } from "@tabler/icons-react";
import Link from "next/link";
import { oddsBadgeVariant } from "@/shared/components/odds-tone";
import { ValuationGapText } from "@/shared/components/valuation-signals";

function IdentityCell({
  thesis,
  checked,
  disableCheck,
  onToggle,
}: {
  thesis: ThesisDetail;
  checked: boolean;
  disableCheck: boolean;
  onToggle: () => void;
}) {
  return (
    <td className="min-w-[176px] px-4 py-3.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          disabled={!checked && disableCheck}
          aria-label={`选择对比 ${thesis.ticker}`}
          className={cn(
            "flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-badge border transition-[background-color,border-color,color] duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 disabled:cursor-not-allowed disabled:opacity-35",
            checked
              ? "border-ink-primary bg-ink-primary text-ink-inverse"
              : "border-strong bg-surface hover:border-ink-primary",
          )}
        >
          {checked ? <IconCheck size={11} stroke={1.5} /> : null}
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Link
              href={`/thesis/${thesis.id}`}
              className="text-base font-semibold text-ink-primary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-accent-coral"
            >
              {thesis.companyName}
            </Link>
            {thesis.currentWeightPct > 0 ? (
              <span className="font-figure text-xs text-ink-muted tabular-nums">
                {thesis.currentWeightPct}%
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 whitespace-nowrap font-mono text-xs text-ink-muted">
            {thesis.ticker} · {thesis.sectorTag}
          </div>
        </div>
      </div>
    </td>
  );
}

function ValuationMetricCells({ thesis }: { thesis: ThesisDetail }) {
  const { valuation } = thesis;
  const exp = calculateImpliedExpectations({ summary: valuation });
  const currency = resolveThesisCurrency({ ticker: thesis.ticker });
  const target = { maximumFractionDigits: 1 };
  return (
    <>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm text-ink-primary tabular-nums">
        <div>{formatMoney(valuation.currentPrice, currency)}</div>
        <div className="text-xs text-ink-muted">
          买点 {formatMoney(exp.hurdleEntry15, currency, target)}
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm tabular-nums">
        <div className="font-semibold text-ink-primary">
          {formatMoney(valuation.base.targetPrice, currency, target)}
        </div>
        <div
          className={
            valuation.upsidePct >= 0 ? "text-xs text-status-pass" : "text-xs text-status-fail"
          }
        >
          {valuation.upsidePct > 0 ? "+" : ""}
          {formatPct(valuation.upsidePct)}
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm text-ink-primary tabular-nums">
        {formatPct(valuation.base.cagrPct)}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm tabular-nums">
        <ValuationGapText
          marginPct={exp.marginOfSafetyPct}
          label="premium"
          passAtPct={25}
          className="text-ink-primary"
        />
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm text-ink-secondary tabular-nums">
        {valuation.bear.returnPct > 0 ? "+" : ""}
        {formatPct(valuation.bear.returnPct)}
      </td>
    </>
  );
}

function RowActionsCell({
  thesis,
  onQuickInspect,
}: {
  thesis: ThesisDetail;
  onQuickInspect: (t: ThesisDetail) => void;
}) {
  return (
    <td className="whitespace-nowrap px-4 py-3.5 text-right">
      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Button variant="outline" size="xs" onClick={() => onQuickInspect(thesis)}>
          速览
        </Button>
        <Link
          href={`/thesis/${thesis.id}`}
          className={cn(buttonVariants({ variant: "titanium", size: "xs" }), "group/cta")}
        >
          <span>进入</span>
          <IconArrowUpRight
            size={13}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
          />
        </Link>
      </div>
    </td>
  );
}

export function PortfolioComparisonRow(p: {
  thesis: ThesisDetail;
  checked: boolean;
  disableCheck: boolean;
  onToggle: () => void;
  onQuickInspect: (t: ThesisDetail) => void;
}) {
  const { valuation } = p.thesis;
  const readiness = calculateResearchReadiness(p.thesis);
  const ratioText = formatSummaryOdds(valuation);
  return (
    <tr
      className={cn(
        "border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/45",
        p.checked && "bg-accent-coral-soft/20",
      )}
    >
      <IdentityCell
        thesis={p.thesis}
        checked={p.checked}
        disableCheck={p.disableCheck}
        onToggle={p.onToggle}
      />
      <ValuationMetricCells thesis={p.thesis} />
      <td className="whitespace-nowrap px-3 py-3.5 text-right">
        <Badge
          variant={oddsBadgeVariant(valuation.convictionZone)}
          className="font-figure tabular-nums"
        >
          {ratioText}
        </Badge>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right">
        <div className="flex justify-end">
          <ReadinessRing
            scorePct={readiness.scorePct}
            size={20}
            label={`${readiness.completedCount}/5`}
          />
        </div>
      </td>
      <RowActionsCell thesis={p.thesis} onQuickInspect={p.onQuickInspect} />
    </tr>
  );
}
