"use client";

import {
  type ConvictionZone,
  calculateImpliedExpectations,
  calculatePriceMarkerPosition,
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

function formatCompactPrice(value: number, currency: string): string {
  return formatMoney(value, currency, { maximumFractionDigits: Number.isInteger(value) ? 0 : 1 });
}

function ScenarioRangeLegend(p: { valuation: ValuationScenarioSummary; currency: string }) {
  return (
    <div className="mt-3 flex items-center justify-between font-mono text-xs tabular-nums">
      <span className="text-ink-muted">
        悲观 {formatCompactPrice(p.valuation.bear.targetPrice, p.currency)}
      </span>
      <span className="inline-flex items-center gap-1.5 font-medium text-accent-coral">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-accent-coral" />
        现价 {formatCompactPrice(p.valuation.currentPrice, p.currency)}
      </span>
      <span className="text-ink-muted">
        乐观 {formatCompactPrice(p.valuation.bull.targetPrice, p.currency)}
      </span>
    </div>
  );
}

function ScenarioRangeRail(p: {
  valuation: ValuationScenarioSummary;
  currency: string;
  hurdle15: number;
  belowHurdle: boolean;
}) {
  const { valuation, currency, hurdle15, belowHurdle } = p;
  const pct = (v: number) =>
    calculatePriceMarkerPosition(v, valuation.bear.targetPrice, valuation.bull.targetPrice);
  const curPos = pct(valuation.currentPrice);
  const basePos = pct(valuation.base.targetPrice);

  return (
    <div className="mt-5">
      <div className="relative h-1.5 w-full rounded-pill bg-muted shadow-input">
        <div
          className={`absolute inset-y-0 rounded-pill transition-[left,width] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none ${
            belowHurdle ? "bg-status-pass/35" : "bg-ink-primary/18"
          }`}
          style={{ left: `${Math.min(curPos, basePos)}%`, width: `${Math.abs(basePos - curPos)}%` }}
        />
        <div
          className="absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-status-pass/75 transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${pct(hurdle15)}%` }}
          title={`15% 安全买点 ${formatCompactPrice(hurdle15, currency)}`}
        />
        <div
          className="absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary/45 transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${basePos}%` }}
          title={`中性目标 ${formatCompactPrice(valuation.base.targetPrice, currency)}`}
        />
        <div
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral shadow-button ring-4 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${curPos}%` }}
          title={`现价 ${formatCompactPrice(valuation.currentPrice, currency)}`}
        />
      </div>
      <ScenarioRangeLegend valuation={valuation} currency={currency} />
    </div>
  );
}

function TargetMetaRow(p: {
  horizonYears: number;
  marginPct: number;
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
  marginPct: number;
  belowHurdle: boolean;
  modelMode?: ValuationModelMode;
}) {
  const { valuation } = p;
  const ratioText =
    valuation.riskRewardRatio !== null ? `${valuation.riskRewardRatio.toFixed(2)}×` : "∞";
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
          className="text-[38px] font-light leading-none tracking-[-0.04em] text-ink-primary"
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
        {valuation.horizonYears} 年复合年化 {valuation.base.cagrPct.toFixed(1)}%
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
  const pctText = pct !== null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : null;
  const pctTone = pct && pct > 0 ? "text-status-pass" : "text-accent-coral";
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
      <MarketSessionBadge session={quote.sessionState} compact />
      <span className="font-medium text-ink-primary">
        {formatMoney(quote.effectivePrice, quote.currency ?? currency)}
      </span>
      {pctText ? <span className={pctTone}>{pctText}</span> : null}
      {quote.fiftyTwoWeekPositionPct !== null ? (
        <span className="text-ink-muted">· 52W {quote.fiftyTwoWeekPositionPct.toFixed(0)}%</span>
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
      <div className="mt-3">
        <ScenarioBreachNotice summary={valuation} reviewHref={p.reviewHref} compact />
      </div>
    </div>
  );
}
