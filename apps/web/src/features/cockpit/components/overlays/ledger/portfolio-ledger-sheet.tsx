"use client";

import type { LedgerPrefill, PortfolioPerformanceResponse } from "@kanon/core";
import { Button } from "@kanon/ui";
import { IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  apiConfirmLegacyCurrency,
  apiCreateLedgerAccount,
  apiRecordLedgerTx,
  apiReverseLedgerTx,
  type LedgerAccountRow,
  type LedgerMutationResult,
  type LedgerTxInput,
} from "../../../lib/inbox-ledger-api";
import { useLedgerSheetData } from "../../../lib/use-ledger-sheet-data";
import { type CreateLedger, LedgerCreateForm } from "./create-form";
import { LedgerSheet } from "./ledger-drafts";
import { LedgerPerformanceLine } from "./performance-line";
import { CurrencyConfirmBar, LedgerBooks, LedgerPositionsList } from "./sheet-parts";
import type { LedgerThesisRef } from "./tx-draft";
import { LedgerTxForm } from "./tx-form";
import { LedgerTxHistory } from "./tx-history";

interface LedgerActions {
  busy: boolean;
  record: (p: LedgerTxInput) => Promise<LedgerMutationResult>;
  reverse: (transactionId: string) => void;
  confirmCurrency: (mode: "as_base" | "infer_by_ticker") => void;
}

function LedgerTxPanel({
  active,
  theses,
  actions,
  prefill,
}: {
  active: LedgerAccountRow;
  theses: readonly LedgerThesisRef[];
  actions: LedgerActions;
  prefill: LedgerPrefill | null;
}) {
  const [open, setOpen] = useState(prefill !== null);
  const record = async (p: LedgerTxInput) => {
    const res = await actions.record(p);
    if (res.ok) setOpen(false);
    return res;
  };
  return (
    <div className="space-y-3">
      <Button
        variant={open ? "ghost" : "outline"}
        aria-expanded={open}
        className="w-full"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? null : <IconPlus size={15} stroke={1.5} />}
        <span>{open ? "收起记账" : "登记成交"}</span>
      </Button>
      {open ? (
        <LedgerTxForm
          accountId={active.id}
          baseCurrency={active.baseCurrency}
          theses={theses}
          busy={actions.busy}
          prefill={prefill}
          onSubmit={record}
        />
      ) : null}
    </div>
  );
}

function ActiveLedgerContent({
  active,
  perf,
  theses,
  actions,
  prefill,
}: {
  active: LedgerAccountRow;
  perf: PortfolioPerformanceResponse | null;
  theses: readonly LedgerThesisRef[];
  actions: LedgerActions;
  prefill: LedgerPrefill | null;
}) {
  const currency = active.baseCurrency;
  const positions = <LedgerPositionsList positions={active.positions} currency={currency} />;
  if (active.ledgerInconsistent) {
    return (
      <div className="space-y-6">
        <CurrencyConfirmBar actions={actions} />
        {positions}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <LedgerPerformanceLine
        perf={perf}
        accountName={active.name}
        cashBalance={active.cashBalance}
        baseCurrency={currency}
      />
      <LedgerTxPanel active={active} theses={theses} actions={actions} prefill={prefill} />
      {positions}
      <LedgerBooks books={active.trialBalance} currency={currency} />
      <LedgerTxHistory
        transactions={active.transactions}
        baseCurrency={currency}
        busy={actions.busy}
        onReverse={actions.reverse}
      />
    </div>
  );
}

function useLedgerActions(active: LedgerAccountRow | undefined, reload: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<LedgerMutationResult>, success: string) => {
    setBusy(true);
    const res = await task();
    setBusy(false);
    if (res.ok) {
      toast.success(success);
      reload();
    }
    return res;
  };
  const actions: LedgerActions = {
    busy,
    record: (p) => run(() => apiRecordLedgerTx(p), "已登记"),
    reverse: (id) => {
      if (!active) return;
      void run(() => apiReverseLedgerTx(active.id, id), "已撤销（已生成反向分录）").then(
        (r) => !r.ok && toast.error(r.error),
      );
    },
    confirmCurrency: (mode) => {
      if (!active) return;
      void run(() => apiConfirmLegacyCurrency(active.id, mode), "币种已确认").then(
        (r) => !r.ok && toast.error(r.error),
      );
    },
  };
  const create: CreateLedger = (initialCash, confirmed, baseCurrency) =>
    run(
      () => apiCreateLedgerAccount("主投研账本", initialCash, confirmed, baseCurrency),
      "已创建账本",
    );
  return { actions, create };
}

export function PortfolioLedgerSheet(p: {
  open: boolean;
  theses: readonly LedgerThesisRef[];
  prefill: LedgerPrefill | null;
  onClose: () => void;
}) {
  const { active, perf, loading, error, reload } = useLedgerSheetData(p.open);
  const { actions, create } = useLedgerActions(active, reload);
  const body =
    loading && !active ? (
      <div className="space-y-3 py-2" aria-busy="true">
        <div className="kanon-shimmer h-16 rounded-panel border border-hairline" />
        <div className="kanon-shimmer h-28 rounded-panel border border-hairline" />
      </div>
    ) : error && !active ? (
      <div className="flex flex-col items-center gap-3 rounded-panel border border-hairline bg-surface p-6 text-center text-xs text-ink-secondary">
        <span>{error}</span>
        <Button variant="outline" size="xs" onClick={reload}>
          重试加载账本
        </Button>
      </div>
    ) : !active ? (
      <LedgerCreateForm busy={actions.busy} onCreate={create} />
    ) : (
      <ActiveLedgerContent
        key={p.prefill ? `${p.prefill.ticker}:${p.prefill.action}` : "manual"}
        active={active}
        perf={perf}
        theses={p.theses}
        actions={actions}
        prefill={p.prefill}
      />
    );
  return (
    <LedgerSheet open={p.open} onClose={p.onClose}>
      {body}
    </LedgerSheet>
  );
}
