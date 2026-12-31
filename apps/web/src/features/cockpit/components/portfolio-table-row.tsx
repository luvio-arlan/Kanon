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
  resolveThesisCurrency,
  shortCompanyName,
  type ThesisDetail,
} from "@kanon/core";
import { Button, buttonVariants, cn, formatTargetPrice, ReadinessRing } from "@kanon/ui";
import { IconArrowUpRight, IconCheck } from "@tabler/icons-react";
import Link from "next/link";
import { CompanyIdentityMark } from "@/shared/components/company/company-identity";
import { PriceDetails } from "@/shared/components/company/price-details";
import { oddsBadgeVariant } from "@/shared/components/odds-tone";
import { OddsTag, ValuationGapText } from "@/shared/components/valuation-signals";

function CompareCheckbox(p: {
  ticker: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={p.onToggle}
      disabled={p.disabled}
      aria-pressed={p.checked}
      aria-label={`选择对比 ${p.ticker}`}
      className={cn(
        "kanon-hit-area flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-badge border transition-[background-color,border-color,color] duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 disabled:cursor-not-allowed disabled:opacity-35",
        p.checked
          ? "border-ink-primary bg-ink-primary text-ink-inverse"
          : "border-strong bg-surface hover:border-ink-primary",
      )}
    >
      {p.checked ? <IconCheck size={11} stroke={1.5} /> : null}
    </button>
  );
}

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
        <CompareCheckbox
          ticker={thesis.ticker}
          checked={checked}
          disabled={!checked && disableCheck}
          onToggle={onToggle}
        />
        <CompanyIdentityMark thesisId={thesis.id} ticker={thesis.ticker} size={36} />
        <div className="min-w-0">
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <Link
              href={`/thesis/${thesis.id}`}
              className="max-w-52 truncate text-sm font-semibold text-ink-primary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-accent-coral"
            >
              {shortCompanyName(thesis.companyName)}
            </Link>
            {thesis.currentWeightPct > 0 ? (
              <span className="font-figure text-xs text-ink-muted tabular-nums">
                {formatWeightPct(thesis.currentWeightPct)}
              </span>
            ) : null}
          </div>
          <div className="mt-1 max-w-56 truncate text-xs leading-4 text-ink-muted">
            <span className="font-mono">{thesis.ticker}</span> · {thesis.sectorTag}
          </div>
        </div>
      </div>
    </td>
  );
}

interface RowValueProps {
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot;
}

function QuoteCellValue({ thesis, quote }: RowValueProps) {
  return (
    <PriceDetails
      ticker={thesis.ticker}
      referencePrice={thesis.currentPrice}
      referencePriceSetAt={thesis.referencePriceSetAt}
      quote={quote}
    />
  );
}

function ValuationMetricCells({ thesis, quote }: RowValueProps) {
  const { valuation } = thesis;
  const exp = calculateImpliedExpectations({ summary: valuation });
  const currency = resolveThesisCurrency({
    ticker: thesis.ticker,
    liveQuoteCurrency: quote?.currency,
  });
  const unset = isUntouchedScenarioSet(valuation);
  return (
    <>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm text-ink-primary tabular-nums">
        <QuoteCellValue thesis={thesis} quote={quote} />
        <div className="mt-1 text-xs leading-4 text-ink-muted">
          买点 {formatTargetPrice(exp.hurdleEntry15, currency)}
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm tabular-nums">
        <div className="font-semibold text-ink-primary">
          {formatTargetPrice(unset ? null : valuation.base.targetPrice, currency)}
        </div>
        {unset ? null : (
          <div
            className={cn(
              "mt-1 text-xs leading-4",
              valuation.upsidePct >= 0 ? "text-status-pass" : "text-status-fail",
            )}
          >
            {formatPct(valuation.upsidePct, 1, { signed: true })}
          </div>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm text-ink-primary tabular-nums">
        {formatPct(unset ? null : valuation.base.cagrPct, 1, { signed: true })}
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
        {formatPct(unset ? null : valuation.bear.returnPct, 1, { signed: true })}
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
          aria-label={`进入 ${thesis.ticker} 研究档案`}
          className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "group/cta")}
        >
          <IconArrowUpRight
            size={15}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
          />
        </Link>
      </div>
    </td>
  );
}

export function PortfolioComparisonRow(p: {
  focused: boolean;
  quote?: MarketQuoteSnapshot;
  thesis: ThesisDetail;
  checked: boolean;
  disableCheck: boolean;
  onToggle: () => void;
  onQuickInspect: (t: ThesisDetail) => void;
}) {
  const { valuation } = p.thesis;
  const readiness = calculateResearchReadiness(p.thesis);
  return (
    <tr
      aria-selected={p.focused}
      className={cn(
        "border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/45",
        p.checked && "bg-muted/60",
        p.focused && "bg-muted ring-1 ring-inset ring-strong",
      )}
    >
      <IdentityCell
        thesis={p.thesis}
        checked={p.checked}
        disableCheck={p.disableCheck}
        onToggle={p.onToggle}
      />
      <ValuationMetricCells thesis={p.thesis} quote={p.quote} />
      <td className="whitespace-nowrap px-3 py-3.5 text-right">
        <OddsTag
          text={formatSummaryOdds(valuation)}
          missing={classifyMissingOdds(valuation)}
          variant={oddsBadgeVariant(valuation)}
        />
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
