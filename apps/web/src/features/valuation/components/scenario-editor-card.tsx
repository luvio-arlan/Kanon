"use client";

import type { ValuationCaseResult } from "@kanon/core";
import { Badge, Card, currencyPrefix, PrecisionSlider, RollingNumber } from "@kanon/ui";

export interface ScenarioEditorCardProps {
  label: string;
  eps: number;
  peMultiple: number;
  epsRange: { min: number; max: number; step: number };
  peRange: { min: number; max: number; step: number };
  result: ValuationCaseResult | null;
  currency?: string;
  targetTestId?: string;
  onChangeEps: (next: number) => void;
  onChangePe: (next: number) => void;
}

function cagrToneOf(result: ValuationCaseResult): string {
  if (result.cagrPct >= 15) return "text-status-pass";
  return result.cagrPct < 0 ? "text-status-fail" : "text-ink-secondary";
}

function ReturnBadge({ returnPct }: { returnPct: number }) {
  return (
    <Badge
      variant={returnPct > 0 ? "pass" : returnPct < 0 ? "fail" : "default"}
      className="font-figure tabular-nums"
    >
      <RollingNumber value={returnPct} suffix="%" decimals={1} signDisplay="exceptZero" />
    </Badge>
  );
}

function ScenarioMetricHeader({
  label,
  result,
  prefix,
  targetTestId,
}: Pick<ScenarioEditorCardProps, "label" | "result" | "targetTestId"> & {
  prefix: string;
}) {
  return (
    <div>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h2 className="text-reading font-semibold tracking-[-0.01em] text-ink-primary">{label}</h2>
        {result ? <ReturnBadge returnPct={result.returnPct} /> : null}
      </div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
        {result ? (
          <RollingNumber
            value={result.targetPrice}
            prefix={prefix}
            decimals={1}
            testId={targetTestId}
            className="min-w-0 truncate text-3xl font-normal tracking-[-0.04em] text-ink-primary"
          />
        ) : (
          <span className="text-3xl font-normal text-ink-muted">—</span>
        )}
        {result ? (
          <span className={`shrink-0 font-figure text-sm tabular-nums ${cagrToneOf(result)}`}>
            年化 <RollingNumber value={result.cagrPct} suffix="%" decimals={1} />
          </span>
        ) : (
          <span className="shrink-0 text-sm text-ink-muted">待设定</span>
        )}
      </div>
    </div>
  );
}

export function ScenarioEditorCard(props: ScenarioEditorCardProps) {
  const prefix = currencyPrefix(props.currency);
  return (
    <Card className="group flex min-w-0 flex-col justify-between overflow-hidden p-5 transition-colors duration-150 ease-[var(--ease-kanon)] focus-within:border-strong @md:p-6">
      <ScenarioMetricHeader
        label={props.label}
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
