"use client";

import {
  formatPrice2,
  MAX_VALUATION_PRICE,
  type MarketQuoteSnapshot,
  PROBABILITY_PRESETS,
  type ProbabilityPreset,
  type ValuationModelMode,
} from "@kanon/core";
import { ButtonGroup, ButtonGroupItem, Card, currencyPrefix, formatMoney, Input } from "@kanon/ui";
import { useState } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";
import { CustomProbabilityPopover } from "./drivers/custom-probability-strip";
import { hasLiveDrift, LivePriceSyncChip } from "./live-price-sync-chip";

const HORIZONS = [2, 3, 5] as const;
const MODEL_MODES: ReadonlyArray<{ id: ValuationModelMode; label: string }> = [
  { id: "pe", label: "PE 主锚" },
  { id: "ev_fcf", label: "EV/FCF" },
  { id: "sotp", label: "SOTP 分部" },
];

function HorizonPills({ value, onChange }: { value: number; onChange: (y: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-ink-muted">投资周期</span>
      <ButtonGroup ariaLabel="投资周期">
        {HORIZONS.map((year) => (
          <ButtonGroupItem
            key={year}
            size="sm"
            selected={value === year}
            onClick={() => onChange(year)}
            className="font-figure tabular-nums"
          >
            {year} 年
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

function ModelModePills({
  modelMode,
  onModelMode,
}: {
  modelMode: ValuationModelMode;
  onModelMode: (mode: ValuationModelMode) => void;
}) {
  return (
    <ButtonGroup ariaLabel="估值模型">
      {MODEL_MODES.map((m) => (
        <ButtonGroupItem
          key={m.id}
          size="sm"
          selected={modelMode === m.id}
          onClick={() => onModelMode(m.id)}
        >
          {m.label}
        </ButtonGroupItem>
      ))}
    </ButtonGroup>
  );
}

function ProbabilityPresetRow(props: {
  activePreset: string | null;
  modelMode: ValuationModelMode;
  bearProb: number;
  baseProb: number;
  bullProb: number;
  onApplyPreset: (preset: ProbabilityPreset) => void;
  onCustomProb: (bearPct: number, basePct: number, bullPct: number) => void;
  onModelMode: (mode: ValuationModelMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-hairline pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-muted">概率权重</span>
        <ButtonGroup ariaLabel="情景概率预设">
          {PROBABILITY_PRESETS.map((preset) => (
            <ButtonGroupItem
              key={preset.id}
              size="sm"
              selected={props.activePreset === preset.id}
              onClick={() => props.onApplyPreset(preset)}
              className="font-figure tabular-nums"
            >
              {preset.label}
            </ButtonGroupItem>
          ))}
        </ButtonGroup>
        <CustomProbabilityPopover
          bearProb={props.bearProb}
          baseProb={props.baseProb}
          bullProb={props.bullProb}
          onApply={props.onCustomProb}
        />
      </div>
      <ModelModePills modelMode={props.modelMode} onModelMode={props.onModelMode} />
    </div>
  );
}

function PriceContextChips(p: {
  currentPrice: number;
  quote?: MarketQuoteSnapshot | null;
  currency?: string;
  latestSecEps?: number | null;
  onPrice: (next: number) => void;
}) {
  return (
    <>
      {p.latestSecEps && p.latestSecEps > 0 ? (
        <span className="rounded-pill border border-hairline bg-titanium-subtle px-2.5 py-1 font-figure text-xs tabular-nums text-ink-secondary">
          年报 EPS {formatMoney(p.latestSecEps, p.currency)}
        </span>
      ) : null}
      {p.quote && hasLiveDrift(p.currentPrice, p.quote.effectivePrice) ? (
        <LivePriceSyncChip
          currentPrice={p.currentPrice}
          quote={p.quote}
          currency={p.currency}
          onPrice={p.onPrice}
        />
      ) : null}
    </>
  );
}

function CurrentPriceControl(p: {
  currentPrice: number;
  quote?: MarketQuoteSnapshot | null;
  currency?: string;
  latestSecEps?: number | null;
  onPrice: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState(formatPrice2(p.currentPrice));
  const prefix = currencyPrefix(p.currency);
  const handleChange = (text: string) => {
    setRaw(text);
    const parsed = numberFieldValue(text);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_VALUATION_PRICE) p.onPrice(parsed);
  };
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-3">
      <label htmlFor="kanon-current-price" className="text-sm font-medium text-ink-primary">
        当前参考价
      </label>
      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 font-mono text-xs text-ink-muted"
        >
          {prefix}
        </span>
        <Input
          id="kanon-current-price"
          type="text"
          inputMode="decimal"
          min={0.5}
          max={MAX_VALUATION_PRICE}
          step={0.5}
          value={editing ? raw : formatPrice2(p.currentPrice)}
          onFocus={() => {
            setRaw(formatPrice2(p.currentPrice));
            setEditing(true);
          }}
          onBlur={() => setEditing(false)}
          onChange={(e) => handleChange(e.target.value)}
          className={`h-9 font-figure tabular-nums ${prefix.trim().length > 1 ? "w-32 pl-11" : "w-28 pl-6.5"}`}
        />
      </div>
      <PriceContextChips {...p} />
    </div>
  );
}

export function ValuationControlsBar(props: {
  currentPrice: number;
  quote?: MarketQuoteSnapshot | null;
  currency?: string;
  horizonYears: number;
  latestSecEps?: number | null;
  activePreset: string | null;
  modelMode: ValuationModelMode;
  bearProb: number;
  baseProb: number;
  bullProb: number;
  onPrice: (next: number) => void;
  onHorizon: (next: number) => void;
  onApplyPreset: (preset: ProbabilityPreset) => void;
  onCustomProb: (bearPct: number, basePct: number, bullPct: number) => void;
  onModelMode: (mode: ValuationModelMode) => void;
}) {
  return (
    <Card className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <CurrentPriceControl
          currentPrice={props.currentPrice}
          quote={props.quote}
          currency={props.currency}
          latestSecEps={props.latestSecEps}
          onPrice={props.onPrice}
        />
        <HorizonPills value={props.horizonYears} onChange={props.onHorizon} />
      </div>
      <ProbabilityPresetRow
        activePreset={props.activePreset}
        modelMode={props.modelMode}
        bearProb={props.bearProb}
        baseProb={props.baseProb}
        bullProb={props.bullProb}
        onApplyPreset={props.onApplyPreset}
        onCustomProb={props.onCustomProb}
        onModelMode={props.onModelMode}
      />
    </Card>
  );
}
