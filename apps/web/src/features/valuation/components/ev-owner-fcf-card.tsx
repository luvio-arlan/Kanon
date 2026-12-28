"use client";

import {
  calculateEvOwnerFcfValuation,
  type EvOwnerFcfResult,
  formatOdds,
  type ValuationDriverInputs,
} from "@kanon/core";
import { Badge, Button, Card, currencyPrefix, formatMoney, Input, RollingNumber } from "@kanon/ui";
import { IconArrowDownRight } from "@tabler/icons-react";
import { useId, useState } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";

export function DriverNumInput(props: {
  label: string;
  value: number | null;
  step?: number;
  placeholder?: string;
  compact?: boolean;
  onChange: (v: number) => void;
}) {
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const formatted = props.value == null ? "" : String(props.value);
  const [raw, setRaw] = useState(formatted);
  const displayed = editing ? raw : formatted;

  const handleChange = (text: string) => {
    setRaw(text);
    const trimmed = text.trim();
    if (!trimmed || trimmed === "-" || trimmed === "." || trimmed === "-.") return;
    const parsed = numberFieldValue(trimmed);
    if (Number.isFinite(parsed)) props.onChange(parsed);
  };

  return (
    <div className="space-y-1">
      <label htmlFor={inputId} className="block truncate text-xs text-ink-muted">
        {props.label}
      </label>
      <Input
        id={inputId}
        type="text"
        inputMode="decimal"
        step={props.step ?? 0.5}
        placeholder={props.placeholder ?? "待填"}
        value={displayed}
        onFocus={() => {
          setRaw(formatted);
          setEditing(true);
        }}
        onBlur={() => setEditing(false)}
        onChange={(e) => handleChange(e.target.value)}
        className={
          props.compact ? "h-9 px-2.5 font-figure text-xs tabular-nums" : "font-figure tabular-nums"
        }
      />
    </div>
  );
}

function EvSummaryGrid({ ev, prefix }: { ev: EvOwnerFcfResult; prefix: string }) {
  return (
    <div className="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-panel border border-hairline bg-canvas/45 py-3 font-figure text-xs tabular-nums">
      <div className="px-3.5">
        <div className="font-sans text-ink-muted">EV 悲观锚</div>
        <div className="mt-1 text-sm font-semibold text-ink-secondary">
          <RollingNumber value={ev.bearTargetPrice} prefix={prefix} decimals={1} />
        </div>
      </div>
      <div className="px-3.5">
        <div className="font-sans text-ink-muted">EV 中性目标</div>
        <div className="mt-1 text-sm font-semibold text-ink-primary">
          <RollingNumber value={ev.baseTargetPrice} prefix={prefix} decimals={1} />{" "}
          <span className={ev.baseUpsidePct >= 0 ? "text-status-pass" : "text-status-fail"}>
            ({ev.baseUpsidePct > 0 ? "+" : ""}
            {ev.baseUpsidePct}%)
          </span>
        </div>
      </div>
      <div className="px-3.5">
        <div className="font-sans text-ink-muted">EV 乐观 / 赔率</div>
        <div className="mt-1 text-sm font-semibold text-status-pass">
          <RollingNumber value={ev.bullTargetPrice} prefix={prefix} decimals={1} /> ·{" "}
          {formatOdds(ev.riskRewardRatio)}
        </div>
      </div>
    </div>
  );
}

interface EvValues {
  baseFcfB: number | null;
  baseMult: number | null;
  cashB: number | null;
  debtB: number | null;
}

function EvInputsGrid({
  f,
  unit,
  onPatch,
}: {
  f: EvValues;
  unit: string;
  onPatch: (p: Partial<ValuationDriverInputs>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <DriverNumInput
        label={`中性远期 Owner FCF (${unit}B)`}
        value={f.baseFcfB}
        onChange={(baseOwnerFcfB) => onPatch({ baseOwnerFcfB })}
      />
      <DriverNumInput
        label="合理 EV/FCF 倍数 (×)"
        value={f.baseMult}
        step={1}
        onChange={(ownerFcfMultipleBase) => onPatch({ ownerFcfMultipleBase })}
      />
      <DriverNumInput
        label={`账面现金 (${unit}B)`}
        value={f.cashB}
        onChange={(cashB) => onPatch({ cashB })}
      />
      <DriverNumInput
        label={`总有息负债 (${unit}B)`}
        value={f.debtB}
        onChange={(totalDebtB) => onPatch({ totalDebtB })}
      />
    </div>
  );
}

function buildEvInputs(props: {
  driverInputs: ValuationDriverInputs;
  initialFcfB: number | null;
  initialCashB: number | null;
  initialDebtB: number | null;
}): EvValues {
  return {
    baseFcfB: props.driverInputs.baseOwnerFcfB ?? props.initialFcfB,
    baseMult: props.driverInputs.ownerFcfMultipleBase ?? null,
    cashB: props.driverInputs.cashB ?? props.initialCashB,
    debtB: props.driverInputs.totalDebtB ?? props.initialDebtB,
  };
}

function EvApplyFooter({
  ev,
  onApply,
}: {
  ev: EvOwnerFcfResult | null;
  onApply: (targets: { bear: number; base: number; bull: number }) => void;
}) {
  const canApply =
    ev !== null && ev.bearTargetPrice > 0 && ev.baseTargetPrice > 0 && ev.bullTargetPrice > 0;
  return (
    <div className="flex justify-end border-t border-hairline pt-3">
      <Button
        variant="titanium"
        size="sm"
        disabled={!canApply}
        onClick={() => {
          if (!canApply || !ev) return;
          onApply({
            bear: ev.bearTargetPrice,
            base: ev.baseTargetPrice,
            bull: ev.bullTargetPrice,
          });
        }}
      >
        <IconArrowDownRight size={14} stroke={1.5} />
        <span>按 EV/FCF 锚定三情景</span>
      </Button>
    </div>
  );
}

function computeEvResult(
  f: EvValues,
  currentPrice: number,
  sharesM: number,
  horizonYears: number,
): EvOwnerFcfResult | null {
  if (f.baseFcfB === null || f.baseMult === null || f.baseFcfB <= 0 || f.baseMult <= 0) return null;
  return calculateEvOwnerFcfValuation({
    currentPrice,
    dilutedSharesM: sharesM,
    cashB: f.cashB ?? 0,
    totalDebtB: f.debtB ?? 0,
    bearOwnerFcfB: Number((f.baseFcfB * 0.72).toFixed(2)),
    baseOwnerFcfB: f.baseFcfB,
    bullOwnerFcfB: Number((f.baseFcfB * 1.32).toFixed(2)),
    bearEvMultiple: Math.max(8, f.baseMult - 5),
    baseEvMultiple: f.baseMult,
    bullEvMultiple: f.baseMult + 5,
    horizonYears,
  });
}

export function EvOwnerFcfCard(props: {
  currentPrice: number;
  horizonYears: number;
  currency?: string;
  sharesM: number;
  initialFcfB: number | null;
  initialCashB: number | null;
  initialDebtB: number | null;
  driverInputs: ValuationDriverInputs;
  onPatchDrivers: (next: Partial<ValuationDriverInputs>) => void;
  onApplyEvTargets?: (targets: { bear: number; base: number; bull: number }) => void;
}) {
  const currency = props.currency ?? "USD";
  const prefix = currencyPrefix(currency);
  const f = buildEvInputs(props);
  const ev = computeEvResult(f, props.currentPrice, props.sharesM, props.horizonYears);
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-primary">EV / Owner FCF 企业价值交叉锚</h3>
        {ev ? (
          <Badge variant="default" className="font-figure tabular-nums">
            EV{" "}
            {formatMoney(ev.currentEvB * 1e9, currency, { scale: "B", maximumFractionDigits: 1 })}
          </Badge>
        ) : null}
      </div>
      <EvInputsGrid f={f} unit={prefix.trim()} onPatch={props.onPatchDrivers} />
      {ev ? (
        <EvSummaryGrid ev={ev} prefix={prefix} />
      ) : (
        <p className="border-t border-hairline pt-3 text-xs text-ink-muted">
          请填写正数 Owner FCF 与 EV/FCF 倍数后计算目标价。
        </p>
      )}
      {props.onApplyEvTargets ? <EvApplyFooter ev={ev} onApply={props.onApplyEvTargets} /> : null}
    </Card>
  );
}
