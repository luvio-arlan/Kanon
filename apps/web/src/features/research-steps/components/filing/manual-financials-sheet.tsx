"use client";

import {
  inferFiscalYearEndMonth,
  type ReportingCurrency,
  type SecAnnualFinancial,
  type SecSnapshot,
} from "@kanon/core";
import { Button, Sheet } from "@kanon/ui";
import { IconCheck, IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";
import { apiSaveManualSecSnapshot } from "../../lib/notes-api";
import {
  CURRENCY_FX,
  createDefaultManualRows,
  createEmptyManualRow,
  type ManualRowDraft,
  parseManualRowToNativeAnnual,
  toManualRowDraft,
} from "./manual-financials-helpers";
import { CurrencyControlsRow, ManualRowsSection } from "./manual-financials-rows";

interface ManualSheetProps {
  open: boolean;
  ticker: string;
  companyName: string;
  snapshot: SecSnapshot | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (next: SecSnapshot) => void;
}

async function persistManualRows(params: {
  ticker: string;
  companyName: string;
  currency: ReportingCurrency;
  fxToUsd: string;
  adrRatio: string;
  rows: readonly ManualRowDraft[];
}) {
  const fx = numberFieldValue(params.fxToUsd);
  const adr = numberFieldValue(params.adrRatio);
  const annuals = params.rows
    .map(parseManualRowToNativeAnnual)
    .filter((r): r is SecAnnualFinancial => r !== null);
  if (annuals.length === 0) return null;
  return apiSaveManualSecSnapshot(params.ticker, {
    entityName: params.companyName,
    reportingCurrency: params.currency,
    valueBasis: "native",
    fxToUsd: fx,
    adrRatio: adr,
    annuals,
  });
}

function useManualSheetState(props: ManualSheetProps) {
  const [currency, setCurrency] = useState<ReportingCurrency>(
    (props.snapshot?.reportingCurrency as ReportingCurrency) || "USD",
  );
  const [fxToUsd, setFxToUsd] = useState(String(props.snapshot?.fxToUsd ?? 1));
  const [adrRatio, setAdrRatio] = useState(String(props.snapshot?.adrRatio ?? 1));
  const fyEndMonth = inferFiscalYearEndMonth(props.snapshot?.annuals ?? []);
  const [rows, setRows] = useState<ManualRowDraft[]>(() =>
    props.snapshot?.annuals.length
      ? props.snapshot.annuals.map((row, i) => toManualRowDraft(row, i, currency))
      : createDefaultManualRows(fyEndMonth),
  );
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const saved = await persistManualRows({
      ticker: props.ticker,
      companyName: props.companyName,
      currency,
      fxToUsd,
      adrRatio,
      rows,
    }).finally(() => setSaving(false));
    if (!saved) return;
    props.onSaved(saved);
    props.onOpenChange(false);
  };
  const addRow = () => setRows((p) => [...p, createEmptyManualRow(p, fyEndMonth)]);
  return {
    currency,
    setCurrency,
    fxToUsd,
    setFxToUsd,
    adrRatio,
    setAdrRatio,
    rows,
    setRows,
    saving,
    submit,
    addRow,
  };
}

function ManualSheetFooter({
  saving,
  disabled,
  onAdd,
  onSubmit,
}: {
  saving: boolean;
  disabled: boolean;
  onAdd: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <Button variant="outline" size="xs" onClick={onAdd}>
        <IconPlus size={13} stroke={1.5} />
        <span>新增财年</span>
      </Button>
      <Button variant="primary" size="sm" disabled={disabled} loading={saving} onClick={onSubmit}>
        {!saving ? <IconCheck size={14} stroke={1.5} /> : null}
        <span>保存</span>
      </Button>
    </div>
  );
}

export function ManualFinancialsSheet(props: ManualSheetProps) {
  return (
    <ManualFinancialsForm
      key={`${props.ticker}:${props.snapshot?.fetchedAt ?? "empty"}:${props.open ? "1" : "0"}`}
      {...props}
    />
  );
}

function canSubmitManualDraft(s: ReturnType<typeof useManualSheetState>): boolean {
  const fx = numberFieldValue(s.fxToUsd);
  const adr = numberFieldValue(s.adrRatio);
  if (!Number.isFinite(fx) || fx <= 0 || !Number.isFinite(adr) || adr <= 0) return false;
  const parsed = s.rows.map((row) => ({ row, annual: parseManualRowToNativeAnnual(row) }));
  const hasMonetary = (a: SecAnnualFinancial | null) =>
    a !== null && [a.revenue, a.netIncome, a.freeCashFlow, a.dilutedEps].some((v) => v !== null);
  if (parsed.some(({ row, annual }) => row.needsLegacyReview && !hasMonetary(annual))) return false;
  if (
    parsed.some(({ row, annual }) =>
      [
        [row.revenueB, annual?.revenue],
        [row.eps, annual?.dilutedEps],
        [row.grossMarginPct, annual?.grossMarginPct],
        [row.netIncomeB, annual?.netIncome],
        [row.fcfB, annual?.freeCashFlow],
        [row.dilutedSharesM, annual?.dilutedShares],
      ].some(([raw, value]) => typeof raw === "string" && raw.trim() && value == null),
    )
  )
    return false;
  return parsed.some(({ annual }) => annual !== null);
}

function ManualFinancialsForm(props: ManualSheetProps) {
  const s = useManualSheetState(props);
  return (
    <Sheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={`${props.ticker} · 全球财报录入`}
      size="lg"
      footer={
        <ManualSheetFooter
          disabled={!canSubmitManualDraft(s)}
          saving={s.saving}
          onAdd={s.addRow}
          onSubmit={() => void s.submit()}
        />
      }
    >
      <div className="space-y-5">
        <CurrencyControlsRow
          currency={s.currency}
          fxToUsd={s.fxToUsd}
          adrRatio={s.adrRatio}
          onCurrency={(c) => {
            s.setCurrency(c);
            s.setFxToUsd(String(CURRENCY_FX[c]));
          }}
          onFx={s.setFxToUsd}
          onAdr={s.setAdrRatio}
        />
        {s.rows.some((row) => row.needsLegacyReview) && (
          <p className="text-xs text-ink-muted">旧版记录仅含折算值，请核对原币数值后保存</p>
        )}
        <ManualRowsSection
          rows={s.rows}
          onPatch={(id, patch) =>
            s.setRows((p) => p.map((r) => (r.id === id ? { ...r, ...patch } : r)))
          }
          onDelete={(id) => s.setRows((p) => p.filter((r) => r.id !== id))}
        />
      </div>
    </Sheet>
  );
}
