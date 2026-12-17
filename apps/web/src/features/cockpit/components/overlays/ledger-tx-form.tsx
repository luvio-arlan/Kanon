"use client";

import { inferCurrencyFromTicker, type LedgerPrefill } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, Input } from "@kanon/ui";
import { useState } from "react";
import type { LedgerMutationResult, LedgerTxInput } from "../../lib/inbox-ledger-api";
import {
  ACTION_LABELS,
  AMOUNT_ACTIONS,
  buildPayload,
  CASH_ACTIONS,
  initialDraft,
  type LedgerAction,
  type LedgerThesisRef,
  type TxDraft,
  todayDateInput,
} from "./ledger-tx-draft";

function NumberField({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/-/g, ""))}
      placeholder={placeholder}
      aria-label={placeholder}
      className="font-mono tabular-nums"
    />
  );
}

function foreignTradeCurrency(draft: TxDraft, baseCurrency: string): string | null {
  if (CASH_ACTIONS.has(draft.action)) return null;
  const c = inferCurrencyFromTicker(draft.ticker.trim());
  return c && c !== baseCurrency ? c : null;
}

function TickerField(p: { value: string; onChange: (v: string) => void }) {
  return (
    <Input
      value={p.value}
      onChange={(e) => p.onChange(e.target.value.toUpperCase())}
      placeholder="代码"
      aria-label="标的代码"
      className="font-mono uppercase"
    />
  );
}

function TxInputs(p: {
  draft: TxDraft;
  baseCurrency: string;
  onPatch: (patch: Partial<TxDraft>) => void;
}) {
  const { draft, baseCurrency, onPatch } = p;
  const isCash = CASH_ACTIONS.has(draft.action);
  const isAmount = AMOUNT_ACTIONS.has(draft.action);
  const fxCurrency = foreignTradeCurrency(draft, baseCurrency);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {!isCash ? (
        <TickerField value={draft.ticker} onChange={(ticker) => onPatch({ ticker })} />
      ) : null}
      <NumberField
        value={draft.qty}
        placeholder={isAmount ? "金额" : "数量"}
        onChange={(qty) => onPatch({ qty })}
      />
      {!isAmount ? (
        <NumberField
          value={draft.price}
          placeholder="成交价"
          onChange={(price) => onPatch({ price })}
        />
      ) : null}
      <NumberField value={draft.fees} placeholder="手续费" onChange={(fees) => onPatch({ fees })} />
      {fxCurrency ? (
        <NumberField
          value={draft.fx}
          placeholder={`${fxCurrency}/${baseCurrency} · 留空取 ECB`}
          onChange={(fx) => onPatch({ fx })}
        />
      ) : null}
      <Input
        type="date"
        value={draft.tradeDate}
        max={todayDateInput()}
        aria-label="成交日期"
        onChange={(e) => onPatch({ tradeDate: e.target.value })}
        className="font-mono tabular-nums"
      />
    </div>
  );
}

function ActionBar({
  value,
  onChange,
}: {
  value: LedgerAction;
  onChange: (a: LedgerAction) => void;
}) {
  return (
    <ButtonGroup ariaLabel="交易类型">
      {ACTION_LABELS.map(([act, label]) => (
        <ButtonGroupItem key={act} size="sm" selected={value === act} onClick={() => onChange(act)}>
          {label}
        </ButtonGroupItem>
      ))}
    </ButtonGroup>
  );
}

function LedgerFormFooter(p: {
  error: string | null;
  linkedTicker: string | null;
  busy: boolean;
  pendingDeviation: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      {p.error ? (
        <span role="alert" className="text-status-fail">
          {p.error}
        </span>
      ) : (
        <span className="text-ink-muted">
          {p.linkedTicker ? `关联档案 · ${p.linkedTicker}` : ""}
        </span>
      )}
      <Button
        variant={p.pendingDeviation ? "outline" : "primary"}
        size="sm"
        loading={p.busy}
        onClick={p.onSubmit}
      >
        <span>{p.pendingDeviation ? "汇率偏离 ECB 超 3% · 确认登记" : "登记成交"}</span>
      </Button>
    </div>
  );
}

interface LedgerTxFormProps {
  accountId: string;
  baseCurrency: string;
  theses: readonly LedgerThesisRef[];
  busy: boolean;
  prefill?: LedgerPrefill | null;
  onSubmit: (p: LedgerTxInput) => Promise<LedgerMutationResult>;
}

export function LedgerTxForm({
  accountId,
  baseCurrency,
  theses,
  busy,
  prefill,
  onSubmit,
}: LedgerTxFormProps) {
  const [draft, setDraft] = useState<TxDraft>(() => initialDraft(prefill));
  const [pendingDeviation, setPendingDeviation] = useState<LedgerTxInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const linked = theses.find((t) => t.ticker.toUpperCase() === draft.ticker.trim().toUpperCase());
  const patch = (p: Partial<TxDraft>) => {
    setPendingDeviation(null);
    setError(null);
    setDraft((d) => ({ ...d, ...p }));
  };
  const send = async (payload: LedgerTxInput) => {
    const res = await onSubmit(payload);
    if (!res.ok && res.code === "FX_DEVIATION") return void setPendingDeviation(payload);
    if (!res.ok) setError(res.error);
  };
  const submit = () => {
    const built = buildPayload(accountId, draft, linked?.id ?? null);
    if (!built.ok) return void setError(built.error);
    void send(built.payload);
  };
  return (
    <div className="kanon-surface-specular space-y-3 rounded-panel border border-hairline bg-surface p-4">
      <ActionBar value={draft.action} onChange={(action) => patch({ action })} />
      <TxInputs draft={draft} baseCurrency={baseCurrency} onPatch={patch} />
      <LedgerFormFooter
        error={error}
        linkedTicker={linked?.ticker ?? null}
        busy={busy}
        pendingDeviation={pendingDeviation !== null}
        onSubmit={() =>
          pendingDeviation ? void send({ ...pendingDeviation, fxDeviationAck: true }) : submit()
        }
      />
    </div>
  );
}
