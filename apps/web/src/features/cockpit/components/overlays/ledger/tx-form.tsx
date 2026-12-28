"use client";

import { inferCurrencyFromTicker, type LedgerPrefill } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, currencyPrefix } from "@kanon/ui";
import { useContext, useState } from "react";
import type { LedgerMutationResult, LedgerTxInput } from "../../../lib/inbox-ledger-api";
import { LedgerDrafts } from "./ledger-drafts";
import {
  ACTION_LABELS,
  AMOUNT_ACTIONS,
  buildPayload,
  CASH_ACTIONS,
  initialDraft,
  type LedgerAction,
  type LedgerThesisRef,
  type TxDraft,
} from "./tx-draft";
import { DateField, FormFailure, NumberField, TickerField } from "./tx-fields";

function tradeCurrencyOf(draft: TxDraft, baseCurrency: string): string {
  if (CASH_ACTIONS.has(draft.action)) return baseCurrency;
  return inferCurrencyFromTicker(draft.ticker.trim()) ?? baseCurrency;
}

function TxInputs(p: {
  draft: TxDraft;
  baseCurrency: string;
  linkedTicker: string | null;
  onPatch: (patch: Partial<TxDraft>) => void;
}) {
  const { draft, baseCurrency, onPatch } = p;
  const isAmount = AMOUNT_ACTIONS.has(draft.action);
  const currency = tradeCurrencyOf(draft, baseCurrency);
  const prefix = currencyPrefix(currency);
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-4 @sm:grid-cols-2">
      {CASH_ACTIONS.has(draft.action) ? null : (
        <TickerField
          value={draft.ticker}
          linkedTicker={p.linkedTicker}
          onChange={(ticker) => onPatch({ ticker })}
        />
      )}
      <DateField value={draft.tradeDate} onChange={(tradeDate) => onPatch({ tradeDate })} />
      <NumberField
        label={isAmount ? "金额" : "数量"}
        leading={isAmount ? prefix : undefined}
        value={draft.qty}
        onChange={(qty) => onPatch({ qty })}
      />
      {isAmount ? null : (
        <NumberField
          label="成交价"
          leading={prefix}
          value={draft.price}
          onChange={(price) => onPatch({ price })}
        />
      )}
      <CostFields draft={draft} currency={currency} baseCurrency={baseCurrency} onPatch={onPatch} />
    </div>
  );
}

function CostFields(p: {
  draft: TxDraft;
  currency: string;
  baseCurrency: string;
  onPatch: (patch: Partial<TxDraft>) => void;
}) {
  return (
    <>
      <NumberField
        label="手续费（选填）"
        leading={currencyPrefix(p.currency)}
        value={p.draft.fees}
        onChange={(fees) => p.onPatch({ fees })}
      />
      {p.currency === p.baseCurrency ? null : (
        <NumberField
          label={`汇率 ${p.currency}/${p.baseCurrency}（选填）`}
          hint="留空时取欧洲央行参考汇率"
          value={p.draft.fx}
          onChange={(fx) => p.onPatch({ fx })}
        />
      )}
    </>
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
    <ButtonGroup ariaLabel="交易类型" equalWidth className="w-full">
      {ACTION_LABELS.map(([act, label]) => (
        <ButtonGroupItem key={act} selected={value === act} onClick={() => onChange(act)}>
          {label}
        </ButtonGroupItem>
      ))}
    </ButtonGroup>
  );
}

function LedgerFormFooter(p: {
  error: string | null;
  busy: boolean;
  pendingDeviation: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-2.5">
      <FormFailure message={p.error} />
      <Button
        variant={p.pendingDeviation ? "outline" : "primary"}
        loading={p.busy}
        onClick={p.onSubmit}
        className="w-full"
      >
        {p.pendingDeviation ? "汇率偏离 ECB 超 3% · 确认登记" : "登记成交"}
      </Button>
    </div>
  );
}

function useLedgerDraft(accountId: string, prefill?: LedgerPrefill | null) {
  const drafts = useContext(LedgerDrafts);
  const key = JSON.stringify([accountId, prefill?.ticker, prefill?.action]);
  const [draft, setDraft] = useState<TxDraft>(() => drafts?.get(key) ?? initialDraft(prefill));
  const update = (patch: Partial<TxDraft>) => {
    const next = { ...draft, ...patch };
    drafts?.set(key, next);
    setDraft(next);
  };
  return { draft, update, reset: () => drafts?.delete(key) };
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
  const { draft, update, reset } = useLedgerDraft(accountId, prefill);
  const [pendingDeviation, setPendingDeviation] = useState<LedgerTxInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const linked = theses.find((t) => t.ticker.toUpperCase() === draft.ticker.trim().toUpperCase());
  const patch = (p: Partial<TxDraft>) => {
    setPendingDeviation(null);
    setError(null);
    update(p);
  };
  const send = async (payload: LedgerTxInput) => {
    const res = await onSubmit(payload);
    if (!res.ok && res.code === "FX_DEVIATION") return void setPendingDeviation(payload);
    if (!res.ok) setError(res.error);
    else reset();
  };
  const submit = () => {
    const built = buildPayload(accountId, draft, linked?.id ?? null);
    if (!built.ok) return void setError(built.error);
    void send(built.payload);
  };
  return (
    <div className="space-y-5 rounded-panel border border-hairline bg-surface p-5">
      <ActionBar value={draft.action} onChange={(action) => patch({ action })} />
      <TxInputs
        draft={draft}
        baseCurrency={baseCurrency}
        linkedTicker={linked?.ticker ?? null}
        onPatch={patch}
      />
      <LedgerFormFooter
        error={error}
        busy={busy}
        pendingDeviation={pendingDeviation !== null}
        onSubmit={() =>
          pendingDeviation ? void send({ ...pendingDeviation, fxDeviationAck: true }) : submit()
        }
      />
    </div>
  );
}
