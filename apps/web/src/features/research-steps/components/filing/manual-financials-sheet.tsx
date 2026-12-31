"use client";

import { inferFiscalYearEndMonth, type ReportingCurrency, type SecSnapshot } from "@kanon/core";
import { Button, Sheet } from "@kanon/ui";
import { IconCheck, IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { apiSaveManualSecSnapshot } from "../../lib/notes-api";
import {
  createFinancialDraft,
  selectReportingCurrency,
  validateFinancialDraft,
} from "./manual-financials-editor";
import { createEmptyManualRow, type ManualRowDraft } from "./manual-financials-helpers";
import { CurrencyControlsRow, ManualRowsSection } from "./manual-financials-rows";

interface ManualSheetProps {
  open: boolean;
  ticker: string;
  companyName: string;
  snapshot: SecSnapshot | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (next: SecSnapshot) => void;
}

function useManualSheetState(props: ManualSheetProps) {
  const fyEndMonth = inferFiscalYearEndMonth(props.snapshot?.annuals ?? []);
  const [editor, setEditor] = useState(() => createFinancialDraft(props.snapshot, fyEndMonth));
  const [expectedSnapshot] = useState(() =>
    props.snapshot ? { source: props.snapshot.source, fetchedAt: props.snapshot.fetchedAt } : null,
  );
  const [saving, setSaving] = useState(false);
  const { active } = editor;
  const validation = validateFinancialDraft(active, props.companyName);
  function setRows(update: (rows: ManualRowDraft[]) => ManualRowDraft[]) {
    setEditor((e) => ({ ...e, active: { ...e.active, rows: update(e.active.rows) } }));
  }
  function updateField(patch: Partial<Pick<typeof active, "fxToUsd" | "adrRatio">>) {
    setEditor((e) => ({ ...e, active: { ...e.active, ...patch } }));
  }
  const submit = async () => {
    if (!validation.input || saving) return;
    setSaving(true);
    const saved = await apiSaveManualSecSnapshot(props.ticker, {
      ...validation.input,
      expectedSnapshot,
    }).finally(() => setSaving(false));
    if (!saved) return;
    props.onSaved(saved);
    props.onOpenChange(false);
  };
  const addRow = () => setRows((p) => [...p, createEmptyManualRow(p, fyEndMonth)]);
  return {
    ...active,
    setCurrency: (c: ReportingCurrency) => setEditor((e) => selectReportingCurrency(e, c)),
    setFxToUsd: (v: string) => updateField({ fxToUsd: v }),
    setAdrRatio: (v: string) => updateField({ adrRatio: v }),
    setRows,
    saving,
    submit,
    addRow,
    error: validation.error,
  };
}

function ManualSheetFooter({
  saving,
  disabled,
  canAdd,
  onAdd,
  onSubmit,
}: {
  saving: boolean;
  disabled: boolean;
  canAdd: boolean;
  onAdd: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <Button variant="outline" size="xs" disabled={!canAdd || saving} onClick={onAdd}>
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
  return <ManualFinancialsForm key={`${props.ticker}:${props.open ? "1" : "0"}`} {...props} />;
}

function ManualFinancialsForm(props: ManualSheetProps) {
  const s = useManualSheetState(props);
  return (
    <Sheet
      open={props.open}
      onOpenChange={(open) => {
        if (!s.saving) props.onOpenChange(open);
      }}
      title={`${props.ticker} · 全球财报录入`}
      size="lg"
      footer={
        <ManualSheetFooter
          disabled={!!s.error || s.saving}
          canAdd={s.rows.length < 10}
          saving={s.saving}
          onAdd={s.addRow}
          onSubmit={() => void s.submit()}
        />
      }
    >
      <fieldset disabled={s.saving} className="@container min-w-0 space-y-4">
        <CurrencyControlsRow
          currency={s.currency}
          fxToUsd={s.fxToUsd}
          adrRatio={s.adrRatio}
          onCurrency={s.setCurrency}
          onFx={s.setFxToUsd}
          onAdr={s.setAdrRatio}
        />
        <p className="text-xs leading-relaxed text-ink-muted">
          每份 ADR 对应的普通股股数，普通股填 1。切换币种时分别保留草稿，保存后仅使用 {s.currency}{" "}
          表内的财年。
        </p>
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
        <p role="status" className="text-xs text-ink-muted">
          {s.error ?? `已核对输入格式 · ${s.currency} · 最多 10 个财年`}
        </p>
      </fieldset>
    </Sheet>
  );
}
