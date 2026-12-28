"use client";

import {
  calculateImpliedExpectations,
  describeValuationGap,
  formatSummaryOdds,
  type ImpliedExpectations,
  MISSING_MARGIN_REASON,
  repriceValuationSummary,
  resolveThesisCurrency,
  type ThesisDetail,
  type ValuationScenarioSummary,
} from "@kanon/core";
import {
  cn,
  currencyPrefix,
  formatQuotePrice,
  RollingNumber,
  targetPriceDecimals,
} from "@kanon/ui";
import { type ReactNode, useMemo } from "react";
import { oddsTextTone } from "@/shared/components/odds-tone";
import { NullableRollingNumber, ValuationGapText } from "@/shared/components/valuation-signals";

function MetricRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-figure tabular-nums">{value}</dd>
    </div>
  );
}

function placeWithin(value: number, low: number, high: number): number {
  if (!(high > low)) return 50;
  return Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
}

function ScenarioTrack({ valuation }: { valuation: ValuationScenarioSummary }) {
  const { bear, base, bull, currentPrice } = valuation;
  const low = Math.min(bear.targetPrice, currentPrice);
  const high = Math.max(bull.targetPrice, currentPrice);
  const at = (value: number) => placeWithin(value, low, high);
  const segment =
    "absolute inset-y-0 transition-[left,width] duration-500 ease-[var(--ease-kanon)]";
  return (
    <div aria-hidden="true" className="relative mt-4 h-2 rounded-pill bg-range-track">
      <span
        className={cn(segment, "rounded-l-pill bg-range-downside")}
        style={{
          left: `${at(bear.targetPrice)}%`,
          width: `${at(base.targetPrice) - at(bear.targetPrice)}%`,
        }}
      />
      <span
        className={cn(segment, "rounded-r-pill bg-range-upside")}
        style={{
          left: `${at(base.targetPrice)}%`,
          width: `${at(bull.targetPrice) - at(base.targetPrice)}%`,
        }}
      />
      <span
        className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral ring-2 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)]"
        style={{ left: `${at(currentPrice)}%` }}
      />
    </div>
  );
}

function AnchorMetrics(p: {
  valuation: ValuationScenarioSummary;
  exp: ImpliedExpectations;
  currency: string;
  prefix: string;
}) {
  const { exp } = p;
  return (
    <dl className="mt-4 space-y-2 text-xs">
      <MetricRow
        label="当前参考"
        value={
          <span className="font-medium text-ink-primary">
            {formatQuotePrice(p.valuation.currentPrice, p.currency)}
          </span>
        }
      />
      <MetricRow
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
      <MetricRow
        label="15% 安全买点"
        value={
          <span
            className={
              exp.isBelowHurdle15
                ? "font-semibold text-status-pass"
                : "font-medium text-ink-primary"
            }
          >
            <NullableRollingNumber
              value={exp.hurdleEntry15}
              reason={MISSING_MARGIN_REASON}
              prefix={p.prefix}
              decimals={targetPriceDecimals(exp.hurdleEntry15 ?? 0)}
            />
          </span>
        }
      />
    </dl>
  );
}

export function ValuationAnchorCard(p: { thesis: ThesisDetail; livePrice?: number }) {
  const currency = resolveThesisCurrency({ ticker: p.thesis.ticker });
  const prefix = currencyPrefix(currency);
  const valuation = useMemo(
    () => repriceValuationSummary(p.thesis.valuation, p.livePrice),
    [p.thesis.valuation, p.livePrice],
  );
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  return (
    <section
      aria-label="估值锚"
      className="rounded-card border border-hairline bg-surface/70 px-4 py-4"
    >
      <div className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span>{valuation.horizonYears} 年中性目标价</span>
        <span>赔率</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <RollingNumber
          value={valuation.base.targetPrice}
          prefix={prefix}
          decimals={targetPriceDecimals(valuation.base.targetPrice)}
          className="text-3xl font-medium tracking-[-0.045em] text-ink-primary"
        />
        <span
          className={cn(
            "font-figure text-base font-semibold tabular-nums",
            oddsTextTone(valuation),
          )}
        >
          {formatSummaryOdds(valuation)}
        </span>
      </div>
      <ScenarioTrack valuation={valuation} />
      <AnchorMetrics valuation={valuation} exp={exp} currency={currency} prefix={prefix} />
    </section>
  );
}
