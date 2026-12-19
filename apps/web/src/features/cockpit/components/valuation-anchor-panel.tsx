"use client";

import {
  type ConvictionZone,
  calculateImpliedExpectations,
  formatPct,
  formatSummaryOdds,
  type MarketQuoteSnapshot,
  repriceValuationSummary,
  resolveThesisCurrency,
  type SparklinePoint,
  type ValuationModelMode,
  type ValuationScenarioSummary,
} from "@kanon/core";
import {
  Badge,
  currencyPrefix,
  formatMoney,
  MarketSessionBadge,
  RollingNumber,
  ValuationSparkline,
} from "@kanon/ui";
import { useMemo } from "react";
import { ScenarioBreachNotice, ValuationGapText } from "@/shared/components/valuation-signals";
import { ScenarioRangeRail } from "./scenario-range-rail";

export interface ValuationAnchorPanelProps {
  ticker?: string;
  valuation: ValuationScenarioSummary;
  priceHistory: readonly SparklinePoint[];
  liveQuote?: MarketQuoteSnapshot;
  modelMode?: ValuationModelMode;
  reviewHref?: string;
}

const ZONE_STYLE: Record<
  ConvictionZone,
  { badgeVariant: "pass" | "titanium" | "warn"; sparkTone: "pass" | "coral" | "ink"; label: string }
> = {
  attractive: { badgeVariant: "pass", sparkTone: "pass", label: "高赔率" },
  balanced: { badgeVariant: "titanium", sparkTone: "ink", label: "均衡" },
  stretched: { badgeVariant: "warn", sparkTone: "coral", label: "偏紧" },
};

function TargetMetaRow(p: {
  horizonYears: number;
  marginPct: number | null;
  belowHurdle: boolean;
  modelMode?: ValuationModelMode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
      <span className="tabular-nums">{p.horizonYears} 年中性目标</span>
      {p.modelMode === "ev_fcf" ? (
        <span className="rounded-badge border border-hairline bg-titanium-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
          EV/FCF
        </span>
      ) : null}
      <span aria-hidden="true">·</span>
      <ValuationGapText marginPct={p.marginPct} decimals={0} />
      {p.belowHurdle ? (
        <span className="font-mono font-medium text-status-pass">· 买点内</span>
      ) : null}
    </div>
  );
}

function TargetHeadline(p: {
  valuation: ValuationScenarioSummary;
  currency: string;
  badgeVariant: "pass" | "titanium" | "warn";
  marginPct: number | null;
  belowHurdle: boolean;
  modelMode?: ValuationModelMode;
}) {
  const { valuation } = p;
  const ratioText = formatSummaryOdds(valuation);
  return (
    <div className="min-w-0">
      <TargetMetaRow
        horizonYears={valuation.horizonYears}
        marginPct={p.marginPct}
        belowHurdle={p.belowHurdle}
        modelMode={p.modelMode}
      />
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <RollingNumber
          value={valuation.base.targetPrice}
          prefix={currencyPrefix(p.currency)}
          decimals={1}
          className="text-display-lg font-light leading-none tracking-[-0.04em] text-ink-primary"
        />
        <Badge
          variant={p.badgeVariant}
          className="whitespace-nowrap font-mono text-xs tabular-nums"
        >
          <RollingNumber
            value={valuation.upsidePct}
            suffix="%"
            decimals={0}
            signDisplay="exceptZero"
          />
          <span className="opacity-45">·</span>
          <span>赔率 {ratioText}</span>
        </Badge>
      </div>
      <div className="mt-2 font-mono text-xs text-ink-secondary tabular-nums">
        {valuation.horizonYears} 年复合年化 {formatPct(valuation.base.cagrPct)}
      </div>
    </div>
  );
}

function resolveExtendedPct(quote: MarketQuoteSnapshot): number | null {
  if (quote.sessionState === "PRE" && quote.preMarketPrice !== null)
    return quote.preMarketChangePct;
  if (quote.sessionState === "POST" && quote.postMarketPrice !== null)
    return quote.postMarketChangePct;
  return quote.regularChangePct;
}

function LiveExtendedMeta({ quote, currency }: { quote?: MarketQuoteSnapshot; currency: string }) {
  if (!quote) return null;
  const pct = resolveExtendedPct(quote);
  const pctText = pct !== null ? `${pct > 0 ? "+" : ""}${formatPct(pct)}` : null;
  const pctTone = pct && pct > 0 ? "text-status-pass" : "text-accent-coral";
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
      <MarketSessionBadge session={quote.sessionState} compact />
      <span className="font-medium text-ink-primary">
        {formatMoney(quote.effectivePrice, quote.currency ?? currency)}
      </span>
      {pctText ? <span className={pctTone}>{pctText}</span> : null}
      {quote.fiftyTwoWeekPositionPct !== null ? (
        <span className="text-ink-muted">· 52W {formatPct(quote.fiftyTwoWeekPositionPct, 0)}</span>
      ) : null}
    </div>
  );
}

export function ValuationAnchorPanel(p: ValuationAnchorPanelProps) {
  const currency = resolveThesisCurrency({
    ticker: p.ticker ?? "",
    liveQuoteCurrency: p.liveQuote?.currency,
  });
  const valuation = useMemo(
    () => repriceValuationSummary(p.valuation, p.liveQuote?.effectivePrice),
    [p.valuation, p.liveQuote?.effectivePrice],
  );
  const zone = ZONE_STYLE[valuation.convictionZone];
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  return (
    <div className="px-6 pb-5 pt-1">
      <div className="flex items-end justify-between gap-4">
        <TargetHeadline
          valuation={valuation}
          currency={currency}
          badgeVariant={zone.badgeVariant}
          marginPct={exp.marginOfSafetyPct}
          belowHurdle={exp.isBelowHurdle15}
          modelMode={p.modelMode}
        />
        <div className="hidden w-36 shrink-0 sm:block">
          <ValuationSparkline
            data={p.priceHistory}
            tone={zone.sparkTone}
            targetPrice={valuation.base.targetPrice}
          />
        </div>
      </div>
      <LiveExtendedMeta quote={p.liveQuote} currency={currency} />
      <ScenarioRangeRail
        valuation={valuation}
        currency={currency}
        hurdle15={exp.hurdleEntry15}
        belowHurdle={exp.isBelowHurdle15}
      />
      <div className="mt-3 empty:hidden">
        <ScenarioBreachNotice summary={valuation} reviewHref={p.reviewHref} compact />
      </div>
    </div>
  );
}
