"use client";

import { inferCurrencyFromTicker, type LedgerPrefill } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, Input } from "@kanon/ui";
import { useState } from "react";
import { toast } from "sonner";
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
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="font-mono tabular-nums"
    />
  );
}

function foreignTradeCurrency(draft: TxDraft, baseCurrency: string): string | null {
  if (CASH_ACTIONS.has(draft.action)) return null;
  const c = inferCurrencyFromTicker(draft.ticker.trim());
  return c && c !== baseCurrency ? c : null;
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
        <Input
          value={draft.ticker}
          onChange={(e) => onPatch({ ticker: e.target.value.toUpperCase() })}
          placeholder="代码"
          className="font-mono uppercase"
        />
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
  const linked = theses.find((t) => t.ticker.toUpperCase() === draft.ticker.trim().toUpperCase());
  const patch = (p: Partial<TxDraft>) => {
    setPendingDeviation(null);
    setDraft((d) => ({ ...d, ...p }));
  };
  const send = async (payload: LedgerTxInput) => {
    const res = await onSubmit(payload);
    if (!res.ok && res.code === "FX_DEVIATION") return void setPendingDeviation(payload);
    if (!res.ok) toast.error(res.error);
  };
  const submit = () => {
    const built = buildPayload(accountId, draft, linked?.id ?? null);
    if (!built.ok) return void toast.error(built.error);
    void send(built.payload);
  };
  return (
    <div className="kanon-surface-specular space-y-3 rounded-panel border border-hairline bg-surface p-4">
      <ActionBar value={draft.action} onChange={(action) => patch({ action })} />
      <TxInputs draft={draft} baseCurrency={baseCurrency} onPatch={patch} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-ink-muted">{linked ? `关联档案 · ${linked.ticker}` : ""}</span>
        <Button
          variant={pendingDeviation ? "outline" : "primary"}
          size="sm"
          loading={busy}
          onClick={() =>
            pendingDeviation ? void send({ ...pendingDeviation, fxDeviationAck: true }) : submit()
          }
        >
          <span>{pendingDeviation ? "汇率偏离 ECB 超 3% · 确认登记" : "登记成交"}</span>
        </Button>
      </div>
    </div>
  );
}
