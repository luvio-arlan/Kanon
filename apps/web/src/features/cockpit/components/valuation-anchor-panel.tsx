"use client";

import {
  type ConvictionZone,
  calculateImpliedExpectations,
  calculatePriceMarkerPosition,
  type MarketQuoteSnapshot,
  repriceValuationSummary,
  type SparklinePoint,
  type ValuationModelMode,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, MarketSessionBadge, RollingNumber, ValuationSparkline } from "@kanon/ui";
import { useMemo } from "react";
import { ScenarioBreachNotice, ValuationGapText } from "@/shared/components/valuation-signals";

export interface ValuationAnchorPanelProps {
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

function formatCompactPrice(value: number): string {
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(1)}`;
}

function ScenarioRangeLegend({ valuation }: { valuation: ValuationScenarioSummary }) {
  return (
    <div className="mt-3 flex items-center justify-between font-mono text-xs tabular-nums">
      <span className="text-ink-muted">悲观 {formatCompactPrice(valuation.bear.targetPrice)}</span>
      <span className="inline-flex items-center gap-1.5 font-medium text-accent-coral">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-accent-coral" />
        现价 {formatCompactPrice(valuation.currentPrice)}
      </span>
      <span className="text-ink-muted">乐观 {formatCompactPrice(valuation.bull.targetPrice)}</span>
    </div>
  );
}

function ScenarioRangeRail({
  valuation,
  hurdle15,
  belowHurdle,
}: {
  valuation: ValuationScenarioSummary;
  hurdle15: number;
  belowHurdle: boolean;
}) {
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
          title={`15% 安全买点 ${formatCompactPrice(hurdle15)}`}
        />
        <div
          className="absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-ink-primary/45 transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${basePos}%` }}
          title={`中性目标 ${formatCompactPrice(valuation.base.targetPrice)}`}
        />
        <div
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral shadow-button ring-4 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none"
          style={{ left: `${curPos}%` }}
          title={`现价 ${formatCompactPrice(valuation.currentPrice)}`}
        />
      </div>
      <ScenarioRangeLegend valuation={valuation} />
    </div>
  );
}

function TargetMetaRow({
  horizonYears,
  marginPct,
  belowHurdle,
  modelMode,
}: {
  horizonYears: number;
  marginPct: number;
  belowHurdle: boolean;
  modelMode?: ValuationModelMode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
      <span className="tabular-nums">{horizonYears} 年中性目标</span>
      {modelMode === "ev_fcf" ? (
        <span className="rounded-badge border border-hairline bg-titanium-subtle px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
          EV/FCF
        </span>
      ) : null}
      <span aria-hidden="true">·</span>
      <ValuationGapText marginPct={marginPct} decimals={0} />
      {belowHurdle ? (
        <span className="font-mono font-medium text-status-pass">· 买点内</span>
      ) : null}
    </div>
  );
}

function TargetHeadline({
  valuation,
  badgeVariant,
  marginPct,
  belowHurdle,
  modelMode,
}: {
  valuation: ValuationScenarioSummary;
  badgeVariant: "pass" | "titanium" | "warn";
  marginPct: number;
  belowHurdle: boolean;
  modelMode?: ValuationModelMode;
}) {
  const ratioText =
    valuation.riskRewardRatio !== null ? `${valuation.riskRewardRatio.toFixed(2)}×` : "∞";
  return (
    <div className="min-w-0">
      <TargetMetaRow
        horizonYears={valuation.horizonYears}
        marginPct={marginPct}
        belowHurdle={belowHurdle}
        modelMode={modelMode}
      />
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <RollingNumber
          value={valuation.base.targetPrice}
          prefix="$"
          decimals={1}
          className="text-[38px] font-light leading-none tracking-[-0.04em] text-ink-primary"
        />
        <Badge variant={badgeVariant} className="whitespace-nowrap font-mono text-xs tabular-nums">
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
  if (quote.sessionState === "PRE" && quote.preMarketPrice !== null) {
    return quote.preMarketChangePct;
  }
  if (quote.sessionState === "POST" && quote.postMarketPrice !== null) {
    return quote.postMarketChangePct;
  }
  return quote.regularChangePct;
}

function LiveExtendedMeta({ quote }: { quote?: MarketQuoteSnapshot }) {
  if (!quote) return null;
  const pct = resolveExtendedPct(quote);
  const pctText = pct !== null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : null;
  const pctTone = pct && pct > 0 ? "text-status-pass" : "text-accent-coral";
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
      <MarketSessionBadge session={quote.sessionState} compact />
      <span className="font-medium text-ink-primary">${quote.effectivePrice.toFixed(2)}</span>
      {pctText ? <span className={pctTone}>{pctText}</span> : null}
      {quote.fiftyTwoWeekPositionPct !== null ? (
        <span className="text-ink-muted">· 52W {quote.fiftyTwoWeekPositionPct.toFixed(0)}%</span>
      ) : null}
    </div>
  );
}

export function ValuationAnchorPanel({
  valuation: anchored,
  priceHistory,
  liveQuote,
  modelMode,
  reviewHref,
}: ValuationAnchorPanelProps) {
  const valuation = useMemo(
    () => repriceValuationSummary(anchored, liveQuote?.effectivePrice),
    [anchored, liveQuote?.effectivePrice],
  );
  const zone = ZONE_STYLE[valuation.convictionZone];
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);

  return (
    <div className="px-6 pb-5 pt-1">
      <div className="flex items-end justify-between gap-4">
        <TargetHeadline
          valuation={valuation}
          badgeVariant={zone.badgeVariant}
          marginPct={exp.marginOfSafetyPct}
          belowHurdle={exp.isBelowHurdle15}
          modelMode={modelMode}
        />
        <div className="hidden w-36 shrink-0 sm:block">
          <ValuationSparkline
            data={priceHistory}
            tone={zone.sparkTone}
            targetPrice={valuation.base.targetPrice}
          />
        </div>
      </div>
      <LiveExtendedMeta quote={liveQuote} />
      <ScenarioRangeRail
        valuation={valuation}
        hurdle15={exp.hurdleEntry15}
        belowHurdle={exp.isBelowHurdle15}
      />
      <div className="mt-3">
        <ScenarioBreachNotice summary={valuation} reviewHref={reviewHref} compact />
      </div>
    </div>
  );
}
