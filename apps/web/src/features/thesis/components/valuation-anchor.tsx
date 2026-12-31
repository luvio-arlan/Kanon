"use client";

import {
  calculateImpliedExpectations,
  describeMissingMargin,
  describeValuationGap,
  formatSummaryOdds,
  type ImpliedExpectations,
  isUntouchedScenarioSet,
  type MarketQuoteSnapshot,
  MISSING_VALUE,
  priceResearchThesis,
  resolveThesisCurrency,
  type ThesisDetail,
  UNSET_SCENARIO_REASON,
  type ValuationScenarioSummary,
} from "@kanon/core";
import {
  Button,
  cn,
  currencyPrefix,
  formatQuotePrice,
  RollingNumber,
  targetPriceDecimals,
} from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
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
    <div aria-hidden="true" className="relative mt-3 h-1.5 rounded-pill bg-range-track">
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
        className="absolute top-1/2 h-3.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-accent-coral ring-2 ring-surface transition-[left] duration-500 ease-[var(--ease-kanon)]"
        style={{ left: `${at(currentPrice)}%` }}
      />
    </div>
  );
}

interface AnchorMetricsProps {
  valuation: ValuationScenarioSummary;
  exp: ImpliedExpectations;
  priceLabel: string;
  currency: string;
  prefix: string;
}

function AnchorMetrics(p: AnchorMetricsProps) {
  const { exp } = p;
  return (
    <dl className="mt-3.5 space-y-1.5 text-xs">
      <MetricRow
        label={p.priceLabel}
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
        label="15% 年化买点"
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
              reason={describeMissingMargin(p.valuation)}
              prefix={p.prefix}
              decimals={targetPriceDecimals(exp.hurdleEntry15 ?? 0)}
            />
          </span>
        }
      />
    </dl>
  );
}

function UnsetAnchor({ onSetScenarios }: { onSetScenarios?: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-muted">
      <span>{UNSET_SCENARIO_REASON}</span>
      {onSetScenarios ? (
        <Button variant="ghost" size="xs" className="-mr-2 px-2" onClick={onSetScenarios}>
          去设定
          <IconArrowRight size={13} stroke={1.5} />
        </Button>
      ) : null}
    </div>
  );
}

const ANCHOR_FIGURE = "font-figure text-2xl font-medium tracking-[-0.04em]";

function AnchorHeader({
  valuation,
  prefix,
  unset,
}: {
  valuation: ValuationScenarioSummary;
  prefix: string;
  unset: boolean;
}) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span>{valuation.horizonYears} 年中性目标价</span>
        <span>赔率</span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2">
        {unset ? (
          <span className={cn(ANCHOR_FIGURE, "text-ink-muted")}>{MISSING_VALUE}</span>
        ) : (
          <RollingNumber
            value={valuation.base.targetPrice}
            prefix={prefix}
            decimals={targetPriceDecimals(valuation.base.targetPrice)}
            className={cn(ANCHOR_FIGURE, "text-ink-primary")}
          />
        )}
        <span
          className={cn("font-figure text-sm font-semibold tabular-nums", oddsTextTone(valuation))}
        >
          {formatSummaryOdds(valuation, { explainMissing: true })}
        </span>
      </div>
    </>
  );
}

export function ValuationAnchorCard(p: {
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot | null;
  onSetScenarios?: () => void;
}) {
  const currency = resolveThesisCurrency({ ticker: p.thesis.ticker });
  const prefix = currencyPrefix(currency);
  const {
    thesis: { valuation },
    priceEvidence,
  } = useMemo(() => priceResearchThesis(p.thesis, p.quote), [p.thesis, p.quote]);
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  const unset = isUntouchedScenarioSet(valuation);
  return (
    <section
      aria-label="估值锚"
      className="rounded-card border border-hairline bg-surface/70 px-4 py-3.5"
    >
      <AnchorHeader valuation={valuation} prefix={prefix} unset={unset} />
      {unset ? (
        <UnsetAnchor onSetScenarios={p.onSetScenarios} />
      ) : (
        <>
          <ScenarioTrack valuation={valuation} />
          <AnchorMetrics
            priceLabel={priceEvidence.label}
            valuation={valuation}
            exp={exp}
            currency={currency}
            prefix={prefix}
          />
        </>
      )}
    </section>
  );
}
