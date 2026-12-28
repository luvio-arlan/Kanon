"use client";

import type { ValuationCaseResult } from "@kanon/core";
import { Badge, Card, currencyPrefix, PrecisionSlider, RollingNumber } from "@kanon/ui";

export interface ScenarioEditorCardProps {
  label: string;
  tone: "warn" | "pass" | "titanium";
  eps: number;
  peMultiple: number;
  epsRange: { min: number; max: number; step: number };
  peRange: { min: number; max: number; step: number };
  result: ValuationCaseResult;
  currency?: string;
  targetTestId?: string;
  onChangeEps: (next: number) => void;
  onChangePe: (next: number) => void;
}

function ScenarioMetricHeader({
  label,
  tone,
  result,
  prefix,
  targetTestId,
}: Pick<ScenarioEditorCardProps, "label" | "tone" | "result" | "targetTestId"> & {
  prefix: string;
}) {
  const cagrTone =
    result.cagrPct >= 15
      ? "text-status-pass"
      : result.cagrPct < 0
        ? "text-status-fail"
        : "text-ink-secondary";
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-reading font-semibold tracking-[-0.01em] text-ink-primary">{label}</h2>
        <Badge variant={tone} className="font-figure tabular-nums">
          <RollingNumber
            value={result.returnPct}
            suffix="%"
            decimals={1}
            signDisplay="exceptZero"
          />
        </Badge>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
        <RollingNumber
          value={result.targetPrice}
          prefix={prefix}
          decimals={1}
          testId={targetTestId}
          className="min-w-0 truncate text-4xl font-light tracking-[-0.04em] text-ink-primary"
        />
        <span className={`shrink-0 font-figure text-sm tabular-nums ${cagrTone}`}>
          年化 <RollingNumber value={result.cagrPct} suffix="%" decimals={1} />
        </span>
      </div>
    </div>
  );
}

export function ScenarioEditorCard(props: ScenarioEditorCardProps) {
  const prefix = currencyPrefix(props.currency);
  return (
    <Card className="group flex min-w-0 flex-col justify-between overflow-hidden p-6 transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-kanon)] focus-within:border-strong focus-within:shadow-card-hover">
      <ScenarioMetricHeader
        label={props.label}
        tone={props.tone}
        result={props.result}
        prefix={prefix}
        targetTestId={props.targetTestId}
      />
      <div className="mt-4 space-y-4">
        <PrecisionSlider
          label="远期 EPS"
          value={props.eps}
          min={props.epsRange.min}
          max={props.epsRange.max}
          step={props.epsRange.step}
          displayValue={`${prefix}${props.eps.toFixed(2)}`}
          onChange={props.onChangeEps}
        />
        <PrecisionSlider
          label="合理 PE"
          value={props.peMultiple}
          min={props.peRange.min}
          max={props.peRange.max}
          step={props.peRange.step}
          displayValue={`${props.peMultiple.toFixed(0)}x`}
          onChange={props.onChangePe}
        />
      </div>
    </Card>
  );
}
