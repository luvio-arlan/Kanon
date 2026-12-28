"use client";

import { Badge, Button, formatMoney } from "@kanon/ui";
import { CompanyMark } from "@/shared/components/company/company-mark";
import type { LedgerAccountRow } from "../../../lib/inbox-ledger-api";

type LedgerPosition = LedgerAccountRow["positions"][number];

function PositionRow({ position, currency }: { position: LedgerPosition; currency: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <CompanyMark ticker={position.ticker} size={32} />
      <div className="min-w-0 flex-1">
        <div className="font-mono text-sm font-semibold text-ink-primary">{position.ticker}</div>
        <div className="mt-0.5 font-figure text-xs text-ink-muted tabular-nums">
          {position.shares.toLocaleString("en-US")} 股
        </div>
      </div>
      <div className="text-right font-figure tabular-nums">
        <div className="text-sm font-medium text-ink-primary">
          {formatMoney(position.shares * position.avgCostBasis, currency)}
        </div>
        <div className="mt-0.5 text-xs text-ink-muted">
          均价 {formatMoney(position.avgCostBasis, currency)}
        </div>
      </div>
    </li>
  );
}

export function LedgerPositionsList({
  positions,
  currency = "USD",
}: {
  positions: LedgerAccountRow["positions"];
  currency?: string;
}) {
  if (positions.length === 0) return null;
  return (
    <section aria-label="持仓成本">
      <h3 className="mb-2.5 text-sm font-semibold text-ink-primary">持仓成本</h3>
      <ul className="divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface">
        {positions.map((position) => (
          <PositionRow key={position.ticker} position={position} currency={currency} />
        ))}
      </ul>
    </section>
  );
}

type TrialBalance = LedgerAccountRow["trialBalance"];

function BooksRow({ label, value, currency }: { label: string; value: number; currency: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="font-figure text-ink-primary tabular-nums">{formatMoney(value, currency)}</dd>
    </div>
  );
}

function booksGap(books: TrialBalance, currency: string): string {
  const gaps = [
    ["现金", books.cashDifference],
    ["持仓成本", books.costDifference],
  ] as const;
  return gaps
    .filter(([, gap]) => gap !== 0)
    .map(([label, gap]) => `${label}相差 ${formatMoney(Math.abs(gap), currency)}`)
    .join("，");
}

export function LedgerBooks({ books, currency }: { books: TrialBalance; currency: string }) {
  if (books.entryCount === 0) return null;
  const gap = books.balanced ? "" : booksGap(books, currency);
  return (
    <section
      aria-label="账目汇总"
      className="space-y-4 rounded-panel border border-hairline bg-surface p-5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-primary">账目汇总</h3>
        <Badge variant={books.balanced ? "pass" : "warn"}>
          {books.balanced ? "已核对" : "待核对"}
        </Badge>
      </div>
      <dl className="grid gap-x-10 gap-y-2.5 @md:grid-cols-2">
        <BooksRow label="现金" value={books.cash} currency={currency} />
        <BooksRow label="投入本金" value={books.capital} currency={currency} />
        <BooksRow label="持仓成本" value={books.securitiesAtCost} currency={currency} />
        <BooksRow label="已实现盈亏" value={books.realizedPnl} currency={currency} />
        <BooksRow label="股息收入" value={books.dividendIncome} currency={currency} />
        <BooksRow label="出入金与股息费用" value={books.fees} currency={currency} />
      </dl>
      <p className="leading-relaxed text-ink-muted">
        {books.balanced
          ? `共 ${books.entryCount} 笔分录，现金加持仓成本等于本金加收益减费用。买卖费用已计入成本与盈亏。`
          : `共 ${books.entryCount} 笔分录，${gap || "借贷两边不相等"}。请核对最近登记的成交。`}
      </p>
    </section>
  );
}

export function CurrencyConfirmBar({
  actions,
}: {
  actions: { busy: boolean; confirmCurrency: (mode: "as_base" | "infer_by_ticker") => void };
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-status-warn/25 bg-status-warn-soft/45 px-4 py-3 text-xs">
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
