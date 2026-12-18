"use client";

import { calculateSotpValuation, type SotpSegment, type SotpValuationResult } from "@kanon/core";
import { Badge, Button, Card, formatMoney, Input } from "@kanon/ui";
import { IconArrowDownRight, IconLayersSubtract, IconPlus, IconTrash } from "@tabler/icons-react";
import { useId } from "react";
import { DriverNumInput } from "../ev-owner-fcf-card";
import { SotpSecImport } from "./sotp-sec-import";

const SEG_NUM_FIELDS = [
  { key: "metricValueB" as const, label: (m: string) => `${m} (B)`, step: 0.5 },
  { key: "bearMultiple" as const, label: () => "悲观×", step: 1 },
  { key: "baseMultiple" as const, label: () => "中性×", step: 1 },
  { key: "bullMultiple" as const, label: () => "乐观×", step: 1 },
];

function SotpSegmentResultCell(p: {
  name: string;
  currency: string;
  baseValB: number | null;
  sharePct: number | null;
  onRemove: () => void;
}) {
  const valLabel = p.baseValB !== null ? fmtCurB(p.baseValB, p.currency) : "—";
  return (
    <div className="flex items-center justify-between sm:col-span-1 sm:flex-col sm:items-end sm:gap-1">
      <span className="font-mono text-xs font-medium tabular-nums text-ink-primary">
        {valLabel}
      </span>
      <div className="flex items-center gap-1">
        <span className="font-mono text-xs tabular-nums text-ink-muted">
          {p.sharePct !== null ? `${p.sharePct}%` : "—"}
        </span>
        <button
          type="button"
          aria-label={`删除 ${p.name} 分部`}
          onClick={p.onRemove}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-item text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-status-fail-soft hover:text-status-fail"
        >
          <IconTrash size={13} stroke={1.5} />
        </button>
      </div>
    </div>
  );
}

function SotpSegmentRow(p: {
  seg: SotpSegment;
  currency: string;
  sharePct: number | null;
  baseValB: number | null;
  onPatch: (patch: Partial<SotpSegment>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid grid-cols-2 items-end gap-2 py-3 sm:grid-cols-12">
      <div className="col-span-2 space-y-1 sm:col-span-3">
        <span className="block text-xs text-ink-muted">业务分部</span>
        <Input
          aria-label="业务分部"
          value={p.seg.name}
          onChange={(e) => p.onPatch({ name: e.target.value })}
          className="h-9 px-2.5 text-xs"
        />
      </div>
      {SEG_NUM_FIELDS.map((f) => (
        <div key={f.key} className="sm:col-span-2">
          <DriverNumInput
            compact
            label={f.label(p.seg.metricLabel)}
            value={p.seg[f.key]}
            step={f.step}
            onChange={(val) => p.onPatch({ [f.key]: val })}
          />
        </div>
      ))}
      <SotpSegmentResultCell
        name={p.seg.name}
        currency={p.currency}
        baseValB={p.baseValB}
        sharePct={p.sharePct}
        onRemove={p.onRemove}
      />
    </div>
  );
}

const fmtCur = (v: number | null, cur: string) => formatMoney(v, cur, { maximumFractionDigits: 1 });
const fmtCurB = (v: number, cur: string) =>
  formatMoney(v * 1e9, cur, { scale: "B", maximumFractionDigits: 1 });

function SotpHeader(p: {
  netCashB: number;
  currency: string;
  disc: number;
  onDisc: (v: number) => void;
}) {
  const discId = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2">
        <IconLayersSubtract size={16} stroke={1.5} className="text-ink-muted" />
        <h3 className="text-sm font-semibold text-ink-primary">SOTP 分部加总估值</h3>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Badge variant="titanium" className="font-mono tabular-nums">
          净现金 {fmtCurB(p.netCashB, p.currency)}
        </Badge>
        <div className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <label htmlFor={discId}>控股折价</label>
          <Input
            id={discId}
            type="number"
            min={0}
            max={40}
            step={1}
            value={p.disc}
            onChange={(e) =>
              Number.isFinite(e.target.valueAsNumber) && p.onDisc(e.target.valueAsNumber)
            }
            className="h-8 w-16 px-2 text-right font-mono text-xs tabular-nums"
          />
          <span className="font-mono">%</span>
        </div>
      </div>
    </div>
  );
}

function SotpFooter(p: {
  res: SotpValuationResult;
  currency: string;
  canAdd: boolean;
  onAdd: () => void;
  onApply: () => void;
}) {
  const { bearTargetPrice: bear, baseTargetPrice: base, bullTargetPrice: bull } = p.res;
  const ready = bear !== null && base !== null && bull !== null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3.5">
      <div className="flex items-center gap-3">
        {p.canAdd ? (
          <Button variant="outline" size="xs" onClick={p.onAdd}>
            <IconPlus size={13} stroke={1.5} />
            <span>添加分部</span>
          </Button>
        ) : null}
        <span className="font-mono text-xs text-ink-secondary tabular-nums">
          悲观 {fmtCur(bear, p.currency)} · 中性{" "}
          <strong className="text-accent-coral">{fmtCur(base, p.currency)}</strong> · 乐观{" "}
          {fmtCur(bull, p.currency)}
        </span>
      </div>
      <Button variant="primary" size="sm" disabled={!ready} onClick={p.onApply}>
        <IconArrowDownRight size={14} stroke={1.5} />
        <span>按 SOTP 锚定三情景</span>
      </Button>
    </div>
  );
}

interface SotpBuilderProps {
  ticker?: string;
  currency?: string;
  currentPrice: number;
  horizonYears: number;
  dilutedSharesM: number;
  netCashB: number;
  segments?: SotpSegment[];
  holdingDiscountPct?: number;
  onChange: (next: { sotpSegments: SotpSegment[]; sotpHoldingDiscountPct: number }) => void;
  onApplyTargets: (targets: { bear: number; base: number; bull: number }) => void;
}

function makeEmptySegment(count: number): SotpSegment {
  return {
    id: `seg-${crypto.randomUUID().slice(0, 8)}`,
    name: `业务分部 ${count + 1}`,
    metricLabel: "EBIT",
    metricValueB: null,
    bearMultiple: null,
    baseMultiple: null,
    bullMultiple: null,
  };
}

function SotpEmptyBanner({ onAddFirst }: { onAddFirst: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 text-xs text-ink-muted">
      <span>尚未配置业务分部</span>
      <Button variant="outline" size="xs" onClick={onAddFirst}>
        <IconPlus size={13} stroke={1.5} /> <span>添加分部</span>
      </Button>
    </div>
  );
}

export function SotpBuilderCard(props: SotpBuilderProps) {
  const currency = props.currency ?? "USD";
  const list = props.segments ?? [];
  const disc = props.holdingDiscountPct ?? 0;
  const res = calculateSotpValuation({ ...props, segments: list, holdingDiscountPct: disc });
  const update = (nextSegs: SotpSegment[], nextDisc = disc) =>
    props.onChange({ sotpSegments: nextSegs, sotpHoldingDiscountPct: nextDisc });
  const apply = () => {
    const { bearTargetPrice: bear, baseTargetPrice: base, bullTargetPrice: bull } = res;
    if (bear !== null && base !== null && bull !== null) props.onApplyTargets({ bear, base, bull });
  };
  return (
    <Card className="space-y-4 p-5">
      <SotpHeader
        netCashB={props.netCashB}
        currency={currency}
        disc={disc}
        onDisc={(v) => update(list, Math.max(0, Math.min(40, v)))}
      />
      {props.ticker ? <SotpSecImport ticker={props.ticker} onImported={update} /> : null}
      {list.length === 0 ? (
        <SotpEmptyBanner onAddFirst={() => update([makeEmptySegment(0)])} />
      ) : (
        <>
          <div className="divide-y divide-hairline">
            {list.map((seg, idx) => (
              <SotpSegmentRow
                key={seg.id}
                seg={seg}
                currency={currency}
                sharePct={res.segments[idx]?.baseSharePct ?? null}
                baseValB={res.segments[idx]?.baseValueB ?? null}
                onPatch={(p) => update(list.map((s, i) => (i === idx ? { ...s, ...p } : s)))}
                onRemove={() => update(list.filter((_, i) => i !== idx))}
              />
            ))}
          </div>
          <SotpFooter
            res={res}
            currency={currency}
            canAdd={list.length < 6}
            onAdd={() => update([...list, makeEmptySegment(list.length)])}
            onApply={apply}
          />
        </>
      )}
    </Card>
  );
}
