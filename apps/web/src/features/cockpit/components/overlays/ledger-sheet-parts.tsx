"use client";

import type { CurrencyCode } from "@kanon/core";
import {
  Button,
  ButtonGroup,
  ButtonGroupItem,
  DisciplineSwitch,
  formatMoney,
  Input,
} from "@kanon/ui";
import { IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { parseNumberField } from "@/shared/lib/input-values";
import type { LedgerAccountRow } from "../../lib/inbox-ledger-api";
import { useInitialCashDraft } from "./ledger-sheet";

export function LedgerPositionsList({
  positions,
  currency = "USD",
}: {
  positions: LedgerAccountRow["positions"];
  currency?: string;
}) {
  if (positions.length === 0) return null;
  return (
    <div className="kanon-surface-specular divide-y divide-hairline rounded-panel border border-hairline bg-surface text-xs">
      {positions.map((pos) => (
        <div
          key={pos.ticker}
          className="flex items-center justify-between px-4 py-2.5 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
        >
          <span className="font-mono font-semibold text-ink-primary">{pos.ticker}</span>
          <span className="font-figure text-ink-secondary tabular-nums">
            {pos.shares} 股 · 均价 {formatMoney(pos.avgCostBasis, currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

const ACCOUNT_CURRENCIES = ["USD", "HKD", "CNY"] as const satisfies readonly CurrencyCode[];

function CurrencyPicker({
  value,
  onChange,
}: {
  value: CurrencyCode;
  onChange: (c: CurrencyCode) => void;
}) {
  return (
    <ButtonGroup ariaLabel="账户币种">
      {ACCOUNT_CURRENCIES.map((c) => (
        <ButtonGroupItem key={c} size="sm" selected={value === c} onClick={() => onChange(c)}>
          {c}
        </ButtonGroupItem>
      ))}
    </ButtonGroup>
  );
}

export function EmptyLedgerState({
  busy,
  onCreate,
}: {
  busy: boolean;
  onCreate: (initialCash: number, confirmed: boolean, baseCurrency: CurrencyCode) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const { cashText, setCashText, baseCurrency, setBaseCurrency } = useInitialCashDraft();

  return (
    <div className="kanon-surface-specular space-y-4 rounded-panel border border-hairline bg-surface p-5 text-xs">
      <div className="space-y-2">
        <div className="font-medium text-ink-primary">初始化账户</div>
        <CurrencyPicker value={baseCurrency} onChange={setBaseCurrency} />
        <Input
          type="text"
          inputMode="decimal"
          min="0"
          value={cashText}
          onChange={(e) => setCashText(e.target.value)}
          aria-label="初始现金"
          placeholder={`初始现金 (${baseCurrency})`}
          className="font-figure tabular-nums"
        />
      </div>
      <DisciplineSwitch
        compact
        label="本账户不使用融资与做空"
        isSelected={confirmed}
        onChange={setConfirmed}
      />
      <Button
        variant="primary"
        size="sm"
        loading={busy}
        disabled={!confirmed}
        onClick={() => {
          const parsed = parseNumberField(cashText, { min: 0 });
          if (!parsed.ok) return void toast.error("请填写初始现金（不少于 0，没有现金请填 0）");
          onCreate(parsed.value, confirmed, baseCurrency);
        }}
      >
        <IconPlus size={14} stroke={1.5} />
        <span>创建账本</span>
      </Button>
    </div>
  );
}

export function CurrencyConfirmBar({
  actions,
}: {
  actions: { busy: boolean; confirmCurrency: (mode: "as_base" | "infer_by_ticker") => void };
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-hairline bg-canvas/60 px-3 py-2 text-xs">
      <span className="text-status-warn">账户币种待确认</span>
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="xs"
          loading={actions.busy}
          onClick={() => actions.confirmCurrency("as_base")}
        >
          <span>按账户币种</span>
        </Button>
        <Button
          variant="outline"
          size="xs"
          loading={actions.busy}
          onClick={() => actions.confirmCurrency("infer_by_ticker")}
        >
          <span>按代码推断</span>
        </Button>
      </div>
    </div>
  );
}
