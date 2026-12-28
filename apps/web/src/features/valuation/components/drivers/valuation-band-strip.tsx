"use client";

import { formatPct } from "@kanon/core";
import { formatMoney, Input } from "@kanon/ui";
import { IconChevronRight } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { numberFieldValue } from "@/shared/lib/input-values";

export interface ImplicitAssumptions {
  terminalGrowthPct: number;
  effectiveTaxRatePct: number;
  terminalRonicPct: number;
  capRonicPct: number;
  exitMultiple: number;
}

const IMPLICIT_FIELDS = [
  ["terminalGrowthPct", "永续 g (%)", "0.2"],
  ["effectiveTaxRatePct", "有效税率 (%)", "1"],
  ["terminalRonicPct", "终值 RONIC (%)", "1"],
  ["capRonicPct", "CAP RONIC (%)", "1"],
  ["exitMultiple", "退出 EV/NOPAT", "1"],
] as const;

const INVALID_VALUE_MSG = "输入为空或超出范围（WACC 须高于永续增长率 0.5% 以上），已恢复原值";

interface BufferedModelInputProps {
  id: string;
  label: string;
  step: number | string;
  value: number;
  labelClassName?: string;
  onCommit: (next: number) => boolean;
}

export function BufferedModelInput(p: BufferedModelInputProps) {
  const [editing, setEditing] = useState(false);
  const [lastProp, setLastProp] = useState(p.value);
  const [raw, setRaw] = useState(String(p.value));
  const [dirtyInvalid, setDirtyInvalid] = useState(false);

  if (!editing && p.value !== lastProp) {
    setLastProp(p.value);
    setRaw(String(p.value));
    setDirtyInvalid(false);
    setEditing(false);
  }
  const handleChange = (text: string) => {
    setRaw(text);
    const parsed = numberFieldValue(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) return setDirtyInvalid(true);
    setDirtyInvalid(!p.onCommit(parsed));
  };
  return (
    <label htmlFor={p.id} className="block space-y-1 text-xs text-ink-secondary">
      <span className={p.labelClassName}>{p.label}</span>
      <Input
        id={p.id}
        type="text"
        inputMode="decimal"
        step={p.step}
        aria-invalid={dirtyInvalid || undefined}
        value={editing ? raw : String(p.value)}
        onFocus={() => {
          setRaw(String(p.value));
          setDirtyInvalid(false);
          setEditing(true);
        }}
        onBlur={() => {
          if (dirtyInvalid) toast.error(INVALID_VALUE_MSG);
          setDirtyInvalid(false);
          setEditing(false);
        }}
        onChange={(e) => handleChange(e.target.value)}
        className="font-figure tabular-nums"
      />
    </label>
  );
}

function ImplicitFieldsGrid({
  vals,
  onChange,
}: {
  vals: ImplicitAssumptions;
  onChange: (k: keyof ImplicitAssumptions, next: number) => boolean;
}) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-hairline pt-3 @md:grid-cols-5">
      {IMPLICIT_FIELDS.map(([key, label, step]) => (
        <BufferedModelInput
          key={key}
          id={`implicit-${key}`}
          label={label}
          step={step}
          value={vals[key]}
          labelClassName="text-ink-muted"
          onCommit={(next) => onChange(key, next)}
        />
      ))}
    </div>
  );
}

export function ImplicitAssumptionsBar({
  vals,
  onChange,
}: {
  vals: ImplicitAssumptions;
  onChange: (k: keyof ImplicitAssumptions, next: number) => boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-panel border border-hairline bg-canvas/45 px-3.5 py-2.5 text-xs">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between text-left text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="font-figure tabular-nums">
          隐含假设 · g {formatPct(vals.terminalGrowthPct)} · t{" "}
          {formatPct(vals.effectiveTaxRatePct, 0)} · RONIC {formatPct(vals.terminalRonicPct, 0)} ·
          EV/NOPAT {vals.exitMultiple.toFixed(0)}×
        </span>
        <IconChevronRight
          size={14}
          stroke={1.5}
          className={`shrink-0 transition-transform duration-150 ease-[var(--ease-kanon)] ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open ? <ImplicitFieldsGrid vals={vals} onChange={onChange} /> : null}
    </div>
  );
}

function BandAxisTrack({
  currency = "USD",
  dcfFairValue,
  mcP10,
  mcP50,
  mcP90,
  currentPrice,
}: {
  currency?: string;
  dcfFairValue: number;
  mcP10: number;
  mcP50: number;
  mcP90: number;
  currentPrice: number;
}) {
  const minVal = Math.max(0, Math.min(mcP10, dcfFairValue, currentPrice) * 0.85);
  const maxVal = Math.max(mcP90, dcfFairValue, currentPrice, minVal + 1) * 1.1;
  const pct = (v: number) =>
    Math.max(1.5, Math.min(98.5, ((v - minVal) / (maxVal - minVal)) * 100));

  return (
    <div className="relative h-6 w-full">
      <div className="absolute left-0 right-0 top-2.5 h-1.5 rounded-pill bg-muted/85 shadow-input" />
      <div
        className="absolute top-2 h-2.5 rounded-pill border border-ink-primary/20 bg-ink-primary/15 transition-[left,width] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none"
        style={{ left: `${pct(mcP10)}%`, width: `${Math.max(2, pct(mcP90) - pct(mcP10))}%` }}
      />
      <div
        role="img"
        aria-label={`蒙特卡洛 P50 现值 ${formatMoney(mcP50, currency, { maximumFractionDigits: 1 })}`}
        className="absolute top-1.5 h-3.5 w-0.5 -translate-x-1/2 rounded-pill bg-ink-secondary transition-[left] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none"
        style={{ left: `${pct(mcP50)}%` }}
      />
      <div
        role="img"
        aria-label={`FCFF DCF 现值 ${formatMoney(dcfFairValue, currency, { maximumFractionDigits: 1 })}`}
        className="absolute top-1 h-4 w-1 -translate-x-1/2 rounded-pill bg-ink-primary transition-[left] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none"
        style={{ left: `${pct(dcfFairValue)}%` }}
      />
      <div
        role="img"
        aria-label={`当前价格 ${formatMoney(currentPrice, currency, { maximumFractionDigits: 1 })}`}
        className="absolute top-0.5 h-5 w-1.5 -translate-x-1/2 rounded-pill bg-accent-coral shadow-button transition-[left] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none"
        style={{ left: `${pct(currentPrice)}%` }}
      />
    </div>
  );
}

export interface UnifiedValuationBandProps {
  currency?: string;
  dcfFairValue: number;
  mcP10: number;
  mcP50: number;
  mcP90: number;
  currentPrice: number;
  probAboveCurrent: number;
  impliedCapYears: number;
  terminalSharePct: number;
  valueDestroyingGrowth: boolean;
  undisclosedItems?: readonly string[];
}

export function UnifiedValuationBand(p: UnifiedValuationBandProps) {
  const currency = p.currency ?? "USD";
  return (
    <div className="space-y-3 rounded-panel border border-hairline bg-canvas/50 p-4 text-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-4 font-figure tabular-nums">
          <span className="text-ink-primary">
            DCF 现值{" "}
            <strong className="text-sm">
              {formatMoney(p.dcfFairValue, currency, { maximumFractionDigits: 1 })}
            </strong>
          </span>
          <span className="text-ink-secondary">
            分布现值 P10 {formatMoney(p.mcP10, currency, { maximumFractionDigits: 0 })} · P50{" "}
            {formatMoney(p.mcP50, currency, { maximumFractionDigits: 1 })} · P90{" "}
            {formatMoney(p.mcP90, currency, { maximumFractionDigits: 0 })}
          </span>
        </div>
        <span className="font-figure text-ink-secondary tabular-nums">
          高于现价 {formatPct(p.probAboveCurrent, 0)} · 隐含 CAP {p.impliedCapYears.toFixed(1)} 年
        </span>
      </div>
      <BandAxisTrack
        currency={currency}
        dcfFairValue={p.dcfFairValue}
        mcP10={p.mcP10}
        mcP50={p.mcP50}
        mcP90={p.mcP90}
        currentPrice={p.currentPrice}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-ink-muted">
        <span className="font-figure tabular-nums">
          现价 {formatMoney(p.currentPrice, currency, { maximumFractionDigits: 1 })}（珊瑚标线） ·
          终值占比 {formatPct(p.terminalSharePct)}
        </span>
        {p.valueDestroyingGrowth ? (
          <span className="text-status-warn">注意：终值 RONIC 低于 WACC，增长将稀释价值</span>
        ) : null}
      </div>
      {p.undisclosedItems?.length ? (
        <p className="text-ink-muted">
          权益桥未录入：{p.undisclosedItems.join("、")}（按 0 计入，现值可能偏高）
        </p>
      ) : null}
    </div>
  );
}
