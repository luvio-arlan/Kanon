"use client";

import type { CurrencyCode, LedgerPrefill, PortfolioPerformanceResponse } from "@kanon/core";
import { Button } from "@kanon/ui";
import { IconPlus } from "@tabler/icons-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  apiConfirmLegacyCurrency,
  apiCreateLedgerAccount,
  apiLoadPortfolioLedger,
  apiLoadPortfolioPerformance,
  apiRecordLedgerTx,
  apiReverseLedgerTx,
  type LedgerAccountRow,
  type LedgerMutationResult,
  type LedgerTxInput,
} from "../../lib/inbox-ledger-api";
import { ResearchInboxSheet } from "./inbox-sheet";
import { LedgerPerformanceLine } from "./ledger-performance-line";
import { LedgerSheet } from "./ledger-sheet";
import { CurrencyConfirmBar, EmptyLedgerState, LedgerPositionsList } from "./ledger-sheet-parts";
import type { LedgerThesisRef } from "./ledger-tx-draft";
import { LedgerTxForm } from "./ledger-tx-form";
import { LedgerTxHistory } from "./ledger-tx-history";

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
    <>
      <div className="flex justify-end">
        <Button variant="outline" size="xs" onClick={() => setOpen((v) => !v)}>
          <IconPlus size={13} stroke={1.5} />
          <span>{open ? "收起记账" : "登记成交"}</span>
        </Button>
      </div>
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
    </>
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
      <div className="space-y-4">
        <CurrencyConfirmBar actions={actions} />
        {positions}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <LedgerPerformanceLine
        perf={perf}
        accountName={active.name}
        cashBalance={active.cashBalance}
        baseCurrency={currency}
      />
      <LedgerTxPanel active={active} theses={theses} actions={actions} prefill={prefill} />
      {positions}
      <LedgerTxHistory
        transactions={active.transactions}
        baseCurrency={currency}
        busy={actions.busy}
        onReverse={actions.reverse}
      />
    </div>
  );
}

function useLedgerSheetData(open: boolean) {
  const [accounts, setAccounts] = useState<LedgerAccountRow[]>([]);
  const [perf, setPerf] = useState<PortfolioPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    void Promise.all([apiLoadPortfolioLedger(), apiLoadPortfolioPerformance()]).then(
      ([acctsRes, perfData]) => {
        if (acctsRes.ok) setAccounts(acctsRes.accounts);
        else setError(acctsRes.error);
        setPerf(perfData);
        setLoading(false);
      },
    );
  }, [open]);
  useEffect(() => reload(), [reload]);
  return { active: accounts[0], perf, loading, error, reload };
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
  const create = (initialCash: number, confirmed: boolean, baseCurrency: CurrencyCode) => {
    void run(
      () => apiCreateLedgerAccount("主投研账本", initialCash, confirmed, baseCurrency),
      "已创建账本",
    ).then((r) => !r.ok && toast.error(r.error));
  };
  return { actions, create };
}

function PortfolioLedgerSheet(p: {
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
      <EmptyLedgerState busy={actions.busy} onCreate={create} />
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

export function CockpitWorkflowSheets(p: {
  inboxOpen: boolean;
  ledgerOpen: boolean;
  theses: readonly LedgerThesisRef[];
  onCloseInbox: () => void;
  onCloseLedger: () => void;
}) {
  const [prefill, setPrefill] = useState<LedgerPrefill | null>(null);
  const tickerByThesisId = useMemo(
    () => new Map(p.theses.map((t) => [t.id, t.ticker])),
    [p.theses],
  );
  return (
    <>
      <ResearchInboxSheet
        open={p.inboxOpen}
        tickerByThesisId={tickerByThesisId}
        onClose={p.onCloseInbox}
        onExecuted={(next) => {
          p.onCloseInbox();
          setPrefill(next);
        }}
      />
      <PortfolioLedgerSheet
        open={p.ledgerOpen || prefill !== null}
        theses={p.theses}
        prefill={prefill}
        onClose={() => {
          setPrefill(null);
          p.onCloseLedger();
        }}
      />
    </>
  );
}
