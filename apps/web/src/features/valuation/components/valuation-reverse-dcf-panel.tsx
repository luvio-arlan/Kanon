"use client";

import {
  calculateImpliedExpectations,
  calculateTrueReverseDcf,
  defaultReverseRonic,
  formatPct,
  isOutlierGrowthPct,
  type ReverseDcfResult,
  type SecAnnualFinancial,
  type ValuationScenarioSummary,
  type valuationEps,
} from "@kanon/core";
import { Badge, ButtonGroup, ButtonGroupItem, Card, RollingNumber } from "@kanon/ui";
import { useState } from "react";
import { ExpectationsContrastCard } from "./drivers/expectations-contrast-card";
import { TsrDecompositionCard } from "./drivers/tsr-decomposition-card";
import { HurdleLadderCard } from "./hurdle-ladder-card";

const HURDLE_OPTIONS = [12, 15, 20] as const;
const TERMINAL_MULTIPLES = [15, 20, 25, 30] as const;
const RONIC_OPTIONS = [0, 20, 30, 50] as const;
const VERDICT_META = {
  underpriced: { label: "隐含增速低于历史", variant: "pass" as const },
  fair: { label: "隐含增速接近历史", variant: "titanium" as const },
  demanding: { label: "隐含增速高于历史", variant: "warn" as const },
};

function PillGroup(props: {
  label: string;
  options: readonly number[];
  value: number;
  suffix: string;
  onSelect: (v: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="text-ink-muted">{props.label}</span>
      <ButtonGroup ariaLabel={props.label}>
        {props.options.map((opt) => (
          <ButtonGroupItem
            key={opt}
            size="sm"
            selected={props.value === opt}
            onClick={() => props.onSelect(opt)}
            className="font-figure tabular-nums"
          >
            {opt}
            {props.suffix}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

function ReverseDcfMetrics({ r }: { r: ReverseDcfResult }) {
  const outlier = isOutlierGrowthPct(r.historicalCagrPct);
  const gap = outlier ? null : r.expectationsGapPct;
  const gapTone = (r.expectationsGapPct ?? 0) >= 0 ? "text-status-pass" : "text-status-warn";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-panel border border-hairline bg-canvas/45 py-3 font-figure text-xs tabular-nums">
        <div className="px-3">
          <div className="font-sans text-ink-muted">隐含 EPS 年化</div>
          <div className="mt-1 text-lg font-semibold text-accent-coral">
            <RollingNumber value={r.requiredCagrPct} suffix="%" decimals={1} />
          </div>
        </div>
        <div className="px-3">
          <div className="font-sans text-ink-muted">历史 EPS 年化</div>
          <div
            className={`mt-1 text-lg font-semibold ${outlier ? "text-ink-muted" : "text-ink-primary"}`}
          >
            {formatPct(r.historicalCagrPct)}
          </div>
          {outlier ? <div className="font-sans text-ink-muted">基数过小，仅供参考</div> : null}
        </div>
        <div className="px-3">
          <div className="whitespace-nowrap font-sans text-ink-muted">历史 − 隐含</div>
          <div className={`mt-1 text-lg font-semibold ${gapTone}`}>
            {formatPct(gap, 1, { signed: true, unit: "pct" })}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 font-figure text-xs text-ink-muted tabular-nums">
        <span>
          再投资率 (g/RONIC):{" "}
          <strong className="text-ink-primary">
            {r.impliedReinvestmentRatePct !== null ? `${r.impliedReinvestmentRatePct}%` : "不限"}
          </strong>
        </span>
        <span>
          所需优势期 (CAP): <strong className="text-ink-primary">{r.impliedCapYears} 年</strong>
        </span>
      </div>
    </div>
  );
}

function ReverseDcfCard(props: {
  result: ReverseDcfResult;
  hurdle: number;
  mult: number;
  baseMultiple: number;
  ronic: number;
  onHurdle: (v: number) => void;
  onMult: (v: number) => void;
  onRonic: (v: number) => void;
}) {
  const badge = VERDICT_META[props.result.verdict];
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-primary">反向折现现金流（Reverse DCF）</h3>
        <Badge
          variant={props.result.historicalCagrPct === null ? "titanium" : badge.variant}
          className="shrink-0 whitespace-nowrap"
        >
          {props.result.historicalCagrPct === null ? "历史 EPS 不可比" : badge.label}
        </Badge>
      </div>
      <div className="space-y-2.5">
        <PillGroup
          label="目标年化折现率"
          options={HURDLE_OPTIONS}
          value={props.hurdle}
          suffix="%"
          onSelect={props.onHurdle}
        />
        <PillGroup
          label="终值合理倍数"
          options={[...new Set([...TERMINAL_MULTIPLES, props.baseMultiple])].sort((a, b) => a - b)}
          value={props.mult}
          suffix="×"
          onSelect={props.onMult}
        />
        <PillGroup
          label="增量资本回报 RONIC"
          options={RONIC_OPTIONS}
          value={props.ronic}
          suffix="%"
          onSelect={props.onRonic}
        />
      </div>
      <ReverseDcfMetrics r={props.result} />
    </Card>
  );
}

interface ReversePanelInputs {
  summary: ValuationScenarioSummary;
  annuals: readonly SecAnnualFinancial[];
  earnings: ReturnType<typeof valuationEps>;
  currency?: string;
}

function useReverseDcf({ summary, annuals, earnings }: ReversePanelInputs) {
  const [hurdle, setHurdle] = useState<number>(15);
  const [mult, setMult] = useState<number>(() => summary.base.peMultiple);
  const [ronic, setRonic] = useState<number>(() => defaultReverseRonic(annuals));
  const trailingEps = earnings.value;
  const exp = calculateImpliedExpectations({ summary, trailingEps });
  const implied =
    trailingEps != null && trailingEps > 0
      ? calculateTrueReverseDcf({
          currentPrice: summary.currentPrice,
          baseMetricPerShare: trailingEps,
          horizonYears: summary.horizonYears,
          hurdleRatePct: hurdle,
          terminalMultiple: mult,
          historicalCagrPct: earnings.epsCagrPct,
          ronicPct: ronic > 0 ? ronic : null,
        })
      : null;
  return {
    implied,
    quality: earnings,
    exp,
    controls: { hurdle, mult, ronic, onHurdle: setHurdle, onMult: setMult, onRonic: setRonic },
  };
}

export function ValuationReverseDcfPanel(props: ReversePanelInputs) {
  const { summary } = props;
  const trailingEps = props.earnings.value;
  const { implied, quality, exp, controls } = useReverseDcf(props);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
        {implied ? (
          <ReverseDcfCard baseMultiple={summary.base.peMultiple} result={implied} {...controls} />
        ) : (
          <Card className="flex items-center p-6 text-xs text-ink-muted">
            {quality.reason}，暂未测算 Reverse-DCF 隐含增速
          </Card>
        )}
        <TsrDecompositionCard summary={summary} trailingEps={trailingEps} />
      </div>
      {implied && (
        <ExpectationsContrastCard
          historicalCagrPct={quality?.epsCagrPct ?? null}
          impliedCagrPct={implied.requiredCagrPct}
          baseCagrPct={exp.baseEpsCagrPct}
          period={quality?.epsPeriod ?? null}
          horizonYears={summary.horizonYears}
        />
      )}
      <HurdleLadderCard summary={summary} currency={props.currency} />
    </div>
  );
}
