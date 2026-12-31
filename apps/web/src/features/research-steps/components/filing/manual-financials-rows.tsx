"use client";

import type { ReportingCurrency } from "@kanon/core";
import { ActionMenu, Input } from "@kanon/ui";
import { IconChevronDown, IconTrash } from "@tabler/icons-react";
import { CURRENCIES, type DraftField, type ManualRowDraft } from "./manual-financials-helpers";

const NUM_COLS: ReadonlyArray<{
  key: DraftField;
  label: string;
  step: number;
}> = [
  { key: "revenueB", label: "营业收入（十亿）", step: 0.1 },
  { key: "grossMarginPct", label: "毛利率 %", step: 0.5 },
  { key: "netIncomeB", label: "净利润（十亿）", step: 0.1 },
  { key: "fcfB", label: "自由现金流（十亿）", step: 0.1 },
  { key: "dilutedSharesM", label: "稀释股本（百万）", step: 1 },
  { key: "eps", label: "EPS", step: 0.1 },
];

function CurrencyPicker({
  currency,
  onCurrency,
}: {
  currency: ReportingCurrency;
  onCurrency: (c: ReportingCurrency) => void;
}) {
  return (
    <ActionMenu
      ariaLabel="选择报表币种"
      triggerClassName="inline-flex h-8 w-full items-center justify-between gap-1 rounded-control border border-hairline bg-surface px-3 font-mono text-xs text-ink-primary hover:border-strong"
      trigger={
        <>
          <span>{currency}</span>
          <IconChevronDown size={13} stroke={1.5} className="kanon-chevron text-ink-muted" />
        </>
      }
      items={CURRENCIES.map((c) => ({
        id: c,
        label: c,
        selected: currency === c,
        onSelect: () => onCurrency(c),
      }))}
    />
  );
}

export function CurrencyControlsRow(p: {
  currency: ReportingCurrency;
  fxToUsd: string;
  adrRatio: string;
  onCurrency: (c: ReportingCurrency) => void;
  onFx: (v: string) => void;
  onAdr: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-3 border-b border-hairline pb-4">
      <div className="space-y-1">
        <span className="text-xs text-ink-muted">报表币种</span>
        <CurrencyPicker currency={p.currency} onCurrency={p.onCurrency} />
      </div>
      <div className="space-y-1">
        <span className="text-xs text-ink-muted">对 USD 汇率</span>
        <Input
          type="text"
          inputMode="decimal"
          step={0.001}
          aria-label="对 USD 汇率"
          readOnly={p.currency === "USD"}
          placeholder="请填写"
          value={p.fxToUsd}
          onChange={(e) => p.onFx(e.target.value)}
          className="h-8 text-right font-figure text-xs tabular-nums"
        />
      </div>
      <div className="space-y-1">
        <span className="text-xs text-ink-muted">ADR 换股比</span>
        <Input
          type="text"
          inputMode="decimal"
          step={1}
          aria-label="ADR 换股比"
          value={p.adrRatio}
          onChange={(e) => p.onAdr(e.target.value)}
          className="h-8 text-right font-figure text-xs tabular-nums"
        />
      </div>
    </div>
  );
}

const ROW_GRID_CLASS =
  "grid-cols-2 @2xl:grid-cols-[minmax(0,1fr)_repeat(6,minmax(0,1fr))_24px] items-center gap-2";

interface RowEditorProps {
  row: ManualRowDraft;
  canDelete: boolean;
  onPatch: (p: Partial<ManualRowDraft>) => void;
  onDelete: () => void;
}

function ManualAnnualRowEditor({ row, canDelete, onPatch, onDelete }: RowEditorProps) {
  return (
    <fieldset
      aria-label={row.fiscalYear || "新增财年"}
      className={`grid min-w-0 border-b border-hairline pb-4 last:border-0 last:pb-0 @2xl:border-0 @2xl:pb-0 ${ROW_GRID_CLASS}`}
    >
      <Input
        aria-label="财年"
        value={row.fiscalYear}
        onChange={(e) => onPatch({ fiscalYear: e.target.value })}
        className="min-w-0 h-9 px-2 font-mono text-xs"
      />
      {NUM_COLS.map((c) => (
        <label htmlFor={`${row.id}-${c.key}`} key={c.key} className="min-w-0 space-y-1">
          <span className="text-xs text-ink-muted @2xl:hidden">{c.label}</span>
          <Input
            type="text"
            inputMode="decimal"
            id={`${row.id}-${c.key}`}
            step={c.step}
            aria-label={c.label}
            value={row[c.key]}
            onChange={(e) => onPatch({ [c.key]: e.target.value })}
            className="h-9 w-full min-w-0 px-2 text-right font-figure text-xs tabular-nums"
          />
        </label>
      ))}
      {canDelete ? (
        <button
          type="button"
          aria-label={`删除 ${row.fiscalYear || "当前"} 财年记录`}
          onClick={onDelete}
          className="col-start-2 row-start-1 flex size-8 cursor-pointer items-center justify-center justify-self-end text-ink-muted hover:text-status-fail @2xl:col-auto @2xl:row-auto"
        >
          <IconTrash size={13} stroke={1.5} />
        </button>
      ) : (
        <span aria-hidden="true" className="col-start-2 row-start-1 @2xl:col-auto @2xl:row-auto" />
      )}
    </fieldset>
  );
}

export function ManualRowsSection(p: {
  rows: readonly ManualRowDraft[];
  onPatch: (id: string, patch: Partial<ManualRowDraft>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className={`${ROW_GRID_CLASS} hidden text-right text-xs text-ink-muted @2xl:grid`}>
        <span className="text-left">财年</span>
        <span>营收(十亿)</span>
        <span>毛利%</span>
        <span>净利(十亿)</span>
        <span>FCF(十亿)</span>
        <span>股本(M)</span>
        <span>EPS</span>
        <span aria-hidden="true" />
      </div>
      {p.rows.map((row) => (
        <ManualAnnualRowEditor
          key={row.id}
          row={row}
          canDelete={p.rows.length > 1}
          onPatch={(patch) => p.onPatch(row.id, patch)}
          onDelete={() => p.onDelete(row.id)}
        />
      ))}
    </div>
  );
}
