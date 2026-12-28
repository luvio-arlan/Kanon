"use client";

import type { LedgerTransactionRow } from "@kanon/core";
import { Button, cn, formatMoney, formatQuotePrice } from "@kanon/ui";
import { IconCash } from "@tabler/icons-react";
import { useState } from "react";
import { CompanyMark } from "@/shared/components/company/company-mark";

const ACTION_LABEL: Record<LedgerTransactionRow["action"], string> = {
  buy: "买入",
  sell: "卖出",
  dividend: "股息",
  deposit: "入金",
  withdraw: "出金",
};

function describeAmount(row: LedgerTransactionRow, baseCurrency: string): string {
  const currency = row.tradeCurrency ?? baseCurrency;
  if (row.action === "buy" || row.action === "sell") {
    return `${row.quantity.toLocaleString("en-US")} 股 @ ${formatQuotePrice(row.price, currency)}`;
  }
  return formatMoney(row.quantity * row.price, currency);
}

function CashMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-control bg-muted text-ink-secondary"
    >
      <IconCash size={15} stroke={1.5} />
    </span>
  );
}

function ReverseAction(p: {
  reversed: boolean;
  confirming: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  if (p.reversed) {
    return <span className="w-14 shrink-0 text-right text-xs text-ink-muted">已撤销</span>;
  }
  return (
    <Button
      variant={p.confirming ? "danger" : "ghost"}
      size="xs"
      loading={p.busy && p.confirming}
      onClick={p.onClick}
    >
      {p.confirming ? "确认撤销此笔" : "撤销"}
    </Button>
  );
}

function TxHistoryRow({
  row,
  reversed,
  baseCurrency,
  confirming,
  busy,
  onClick,
}: {
  row: LedgerTransactionRow;
  reversed: boolean;
  baseCurrency: string;
  confirming: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  const isCash = row.ticker === "CASH";
  return (
    <li className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      {isCash ? <CashMark /> : <CompanyMark ticker={row.ticker} size={28} />}
      <div className={cn("min-w-0 flex-1", reversed && "line-through opacity-60")}>
        <div className="truncate text-sm font-medium text-ink-primary">
          {ACTION_LABEL[row.action]}
          {isCash ? "" : ` ${row.ticker}`}
        </div>
        <div className="mt-0.5 font-figure text-xs text-ink-muted tabular-nums">
          {row.tradeDate}
        </div>
      </div>
      <span
        className={cn(
          "shrink-0 font-figure text-sm tabular-nums",
          reversed ? "text-ink-muted line-through" : "text-ink-primary",
        )}
      >
        {describeAmount(row, baseCurrency)}
      </span>
      <ReverseAction reversed={reversed} confirming={confirming} busy={busy} onClick={onClick} />
    </li>
  );
}

export function LedgerTxHistory({
  transactions,
  baseCurrency,
  busy,
  onReverse,
}: {
  transactions: readonly LedgerTransactionRow[];
  baseCurrency: string;
  busy: boolean;
  onReverse: (transactionId: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const reversedIds = new Set(
    transactions.map((t) => t.reversesTxId).filter((id): id is string => Boolean(id)),
  );
  const rows = transactions.filter((t) => !t.reversesTxId);
  if (rows.length === 0) return null;
  return (
    <section aria-label="成交记录">
      <h3 className="mb-2.5 text-sm font-semibold text-ink-primary">成交记录</h3>
      <ul className="divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface">
        {rows.map((row) => (
          <TxHistoryRow
            key={row.id}
            row={row}
            reversed={reversedIds.has(row.id)}
            baseCurrency={baseCurrency}
            confirming={confirmId === row.id}
            busy={busy}
            onClick={() => (confirmId === row.id ? onReverse(row.id) : setConfirmId(row.id))}
          />
        ))}
      </ul>
    </section>
  );
}
