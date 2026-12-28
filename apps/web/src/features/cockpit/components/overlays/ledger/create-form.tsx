"use client";

import type { CurrencyCode } from "@kanon/core";
import {
  Button,
  ButtonGroup,
  ButtonGroupItem,
  currencyPrefix,
  DisciplineSwitch,
  Field,
  Input,
} from "@kanon/ui";
import { type FormEvent, useState } from "react";
import { parseNumberField } from "@/shared/lib/input-values";
import type { LedgerMutationResult } from "../../../lib/inbox-ledger-api";
import { useInitialCashDraft } from "./ledger-drafts";
import { FormFailure } from "./tx-fields";

const ACCOUNT_CURRENCIES = [
  ["USD", "美元"],
  ["HKD", "港元"],
  ["CNY", "人民币"],
] as const satisfies ReadonlyArray<readonly [CurrencyCode, string]>;

export type CreateLedger = (
  initialCash: number,
  confirmed: boolean,
  baseCurrency: CurrencyCode,
) => Promise<LedgerMutationResult>;

function CurrencyField(p: { value: CurrencyCode; onChange: (c: CurrencyCode) => void }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-ink-secondary">账户币种</div>
      <ButtonGroup ariaLabel="账户币种" equalWidth className="w-full">
        {ACCOUNT_CURRENCIES.map(([code, name]) => (
          <ButtonGroupItem key={code} selected={p.value === code} onClick={() => p.onChange(code)}>
            {name} {code}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

function CashField(p: {
  currency: CurrencyCode;
  value: string;
  error: string | null;
  onChange: (next: string) => void;
}) {
  return (
    <Field label="初始现金" error={p.error}>
      {(control) => (
        <Input
          {...control}
          inputMode="decimal"
          leading={currencyPrefix(p.currency)}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          className="h-11 font-figure text-base tabular-nums"
        />
      )}
    </Field>
  );
}

export function LedgerCreateForm({ busy, onCreate }: { busy: boolean; onCreate: CreateLedger }) {
  const [confirmed, setConfirmed] = useState(false);
  const [cashError, setCashError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { cashText, setCashText, baseCurrency, setBaseCurrency } = useInitialCashDraft();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!confirmed || busy) return;
    const parsed = parseNumberField(cashText, { min: 0 });
    if (!parsed.ok) return setCashError("请填写不少于 0 的金额，没有现金就填 0");
    const res = await onCreate(parsed.value, confirmed, baseCurrency);
    setFailure(res.ok ? null : res.error);
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-6 py-1">
      <CurrencyField value={baseCurrency} onChange={setBaseCurrency} />
      <CashField
        currency={baseCurrency}
        value={cashText}
        error={cashError}
        onChange={(next) => {
          setCashError(null);
          setCashText(next);
        }}
      />
      <DisciplineSwitch
        label="本账户不使用融资与做空"
        description="现金不足的买入和超过持仓的卖出不会入账"
        isSelected={confirmed}
        onChange={setConfirmed}
      />
      <div className="space-y-2.5">
        <FormFailure message={failure} />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={busy}
          disabled={!confirmed}
          className="w-full"
        >
          创建账本
        </Button>
      </div>
    </form>
  );
}
