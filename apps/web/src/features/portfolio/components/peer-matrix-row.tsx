"use client";

import {
  formatOdds,
  formatPct,
  formatWeightPct,
  isOddsAtLeast,
  type PeerCompRow,
  shortCompanyName,
} from "@kanon/core";
import { buttonVariants, cn, formatTargetPrice } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { PriceDetails } from "@/shared/components/company/price-details";
import { QuoteSessionBadge } from "@/shared/components/company/quote-session-badge";
import { OddsTag, ValuationGapText } from "@/shared/components/valuation-signals";

const NUMERIC_CELL = "whitespace-nowrap px-3 py-3.5 text-right font-figure text-sm tabular-nums";
const SUBLINE = "mt-1 text-xs leading-4";

function describeWeightGap(gapPct: number | null): string {
  if (gapPct === null) return "暂不测算";
  if (gapPct > 1) return `可增 ${formatPct(gapPct, 0, { signed: true })}`;
  return gapPct < -1 ? `超配 ${formatPct(Math.abs(gapPct), 0)}` : "均衡";
}

function TargetCell({ row, currency }: { row: PeerCompRow; currency: string }) {
  const { upsidePct } = row;
  return (
    <td className={NUMERIC_CELL}>
      <div className="font-semibold text-ink-primary">
        {formatTargetPrice(row.baseTargetPrice, currency)}
      </div>
      {upsidePct === null ? null : (
        <div className={cn(SUBLINE, upsidePct >= 0 ? "text-status-pass" : "text-status-fail")}>
          {formatPct(upsidePct, 1, { signed: true })}
        </div>
      )}
    </td>
  );
}

function PeerMetricsCells({ row, currency }: { row: PeerCompRow; currency: string }) {
  return (
    <>
      <td className={cn(NUMERIC_CELL, "text-ink-secondary")}>
        {formatPct(row.drawdownFrom52wHighPct)}
      </td>
      <TargetCell row={row} currency={currency} />
      <td className={cn(NUMERIC_CELL, "text-ink-primary")}>
        {formatPct(row.baseCagrPct, 1, { signed: true })}
      </td>
      <td className={NUMERIC_CELL}>
        <ValuationGapText
          marginPct={row.marginOfSafetyPct}
          label="premium"
          passAtPct={25}
          className="text-ink-primary"
        />
      </td>
      <td className={NUMERIC_CELL}>
        <OddsTag
          text={formatOdds(row.riskRewardRatio)}
          missing={row.missingOdds}
          variant={isOddsAtLeast(row.riskRewardRatio, 2.5) ? "pass" : "titanium"}
        />
      </td>
      <td className={NUMERIC_CELL}>
        <div className="text-ink-primary">
          {formatWeightPct(row.currentWeightPct)}
          <span className="text-ink-muted"> / {formatWeightPct(row.kellyMaxPct)}</span>
        </div>
        <div className={cn(SUBLINE, "font-sans text-ink-muted")}>
          {describeWeightGap(row.weightGapPct)}
        </div>
      </td>
      <td className={cn(NUMERIC_CELL, "text-ink-secondary")}>
        {row.upcomingCatalysts > 0 ? `${row.upcomingCatalysts} 项` : "—"}
      </td>
    </>
  );
}

function CompanyCell({ row }: { row: PeerCompRow }) {
  return (
    <td className="whitespace-nowrap py-3.5 pl-5 pr-3">
      <div className="flex items-center gap-3">
        <CompanyMark ticker={row.ticker} size={36} />
        <div className="min-w-0">
          <Link
            href={`/thesis/${row.thesisId}`}
            className="block max-w-52 truncate text-sm font-semibold text-ink-primary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-accent-coral"
          >
            {shortCompanyName(row.companyName)}
          </Link>
          <div className={cn(SUBLINE, "max-w-52 truncate text-ink-muted")}>
            <span className="font-mono">{row.ticker}</span> · {row.sectorTag}
          </div>
        </div>
      </div>
    </td>
  );
}

function PriceCell({ row, currency }: { row: PeerCompRow; currency: string }) {
  return (
    <td className={NUMERIC_CELL}>
      <div className="flex items-center justify-end gap-2">
        {row.sessionState ? (
          <QuoteSessionBadge ticker={row.ticker} session={row.sessionState} />
        ) : null}
        <PriceDetails
          ticker={row.ticker}
          referencePrice={row.anchorPrice}
          referencePriceSetAt={row.referencePriceSetAt}
          quote={row.quote}
          className="font-semibold text-ink-primary"
        />
      </div>
      <div
        className={cn(
          SUBLINE,
          row.belowHurdle15 ? "font-sans font-medium text-status-pass" : "text-ink-muted",
        )}
      >
        {row.belowHurdle15 ? "买点内" : `买点 ${formatTargetPrice(row.hurdleEntry15, currency)}`}
      </div>
    </td>
  );
}

export function PeerCompTr({ row, currency }: { row: PeerCompRow; currency: string }) {
  return (
    <tr className="group/row border-t border-hairline align-middle transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/35">
      <CompanyCell row={row} />
      <PriceCell row={row} currency={currency} />
      <PeerMetricsCells row={row} currency={currency} />
      <td className="w-12 whitespace-nowrap py-3.5 pl-1 pr-4 text-right">
        <Link
          href={`/thesis/${row.thesisId}?step=4`}
          aria-label={`打开 ${row.ticker} 的估值`}
          className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "group/cta")}
        >
          <IconArrowUpRight
            size={15}
            stroke={1.5}
            className="transition-transform duration-150 group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
          />
        </Link>
      </td>
    </tr>
  );
}
