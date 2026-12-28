"use client";

import type { ThesisDetail } from "@kanon/core";
import { ActionMenu, Badge, Button } from "@kanon/ui";
import { IconArrowsLeftRight, IconChevronDown } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import {
  apiListPortfolioAccounts,
  apiPreviewRebalance,
  type LedgerAccountSummary,
  type RebalancePreviewData,
} from "../../lib/portfolio-w2-api";
import { buildTrades, type LegDraft, LegInputRow, QuickTickerPills } from "./rebalance-legs";
import { RebalancePreviewResult } from "./rebalance-preview-result";

export interface RebalancePreviewPanelProps {
  open: boolean;
  theses: readonly ThesisDetail[];
}

function AccountSelector({
  accounts,
  accountId,
  onSelect,
}: {
  accounts: readonly LedgerAccountSummary[];
  accountId: string | null;
  onSelect: (id: string | null) => void;
}) {
  if (accounts.length === 0) return null;
  const active = accounts.find((a) => a.id === accountId);
  return (
    <ActionMenu
      ariaLabel="选择预演账本账户"
      triggerClassName="h-8 px-2.5 text-xs"
      trigger={
        <>
          <span className="max-w-[160px] truncate">
            {active ? `${active.name} (${active.baseCurrency})` : "自动匹配账本"}
          </span>
          <IconChevronDown
            size={13}
            stroke={1.5}
            className="kanon-chevron text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
          />
        </>
      }
      items={accounts.map((a) => ({
        id: a.id,
        label: a.name,
        description: a.baseCurrency,
        selected: a.id === accountId,
        onSelect: () => onSelect(a.id),
      }))}
    />
  );
}

function useRebalanceAccounts(open: boolean) {
  const [accounts, setAccounts] = useState<LedgerAccountSummary[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    void apiListPortfolioAccounts(ctrl.signal).then((list) => {
      if (ctrl.signal.aborted || !list) return;
      setAccounts(list);
      setAccountId((prev) => prev ?? list[0]?.id ?? null);
    });
    return () => ctrl.abort();
  }, [open]);

  return { accounts, accountId, setAccountId };
}

function focusById(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

function RebalanceSubmit(p: { loading: boolean; error: string | null; onSubmit: () => void }) {
  return (
    <div className="flex items-center justify-end gap-3">
      {p.error ? (
        <span role="alert" className="text-xs text-status-fail">
          {p.error}
        </span>
      ) : null}
      <Button variant="primary" size="sm" loading={p.loading} onClick={p.onSubmit}>
        {!p.loading ? <IconArrowsLeftRight size={14} stroke={1.5} /> : null}
        <span>预演调仓</span>
      </Button>
    </div>
  );
}

function RebalanceInputForm(p: {
  theses: readonly ThesisDetail[];
  trimLeg: LegDraft;
  addLeg: LegDraft;
  loading: boolean;
  error: string | null;
  onTrimLeg: (next: LegDraft) => void;
  onAddLeg: (next: LegDraft) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4 border-t border-hairline pt-4">
      <LegInputRow
        idPrefix="rebal-trim"
        label="减仓标的"
        weightLabel="减少仓位 %"
        draft={p.trimLeg}
        onChange={p.onTrimLeg}
      />
      <LegInputRow
        idPrefix="rebal-add"
        label="加仓标的"
        weightLabel="增加仓位 %"
        draft={p.addLeg}
        onChange={p.onAddLeg}
      />
      <QuickTickerPills
        theses={p.theses}
        onPickTrim={(ticker) => {
          p.onTrimLeg({ ...p.trimLeg, ticker });
          focusById("rebal-trim-weight");
        }}
        onPickAdd={(ticker) => {
          p.onAddLeg({ ...p.addLeg, ticker });
          focusById("rebal-add-weight");
        }}
      />
      <RebalanceSubmit loading={p.loading} error={p.error} onSubmit={p.onSubmit} />
    </div>
  );
}

export function RebalancePreviewPanel({ open, theses }: RebalancePreviewPanelProps) {
  const { accounts, accountId, setAccountId } = useRebalanceAccounts(open);
  const [trimLeg, setTrimLeg] = useState<LegDraft>({ ticker: "", weightPct: "" });
  const [addLeg, setAddLeg] = useState<LegDraft>({ ticker: "", weightPct: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RebalancePreviewData | null>(null);

  async function handlePreview() {
    const trades = buildTrades(trimLeg, addLeg);
    if (!trades) {
      setError("至少填写一条标的及权重（%）");
      return;
    }
    setError(null);
    setLoading(true);
    const data = await apiPreviewRebalance({ accountId, trades }).finally(() => setLoading(false));
    if (data) setResult(data);
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-primary">减一只，加一只</h3>
            <Badge variant="titanium">只算不写入账本</Badge>
          </div>
          <AccountSelector accounts={accounts} accountId={accountId} onSelect={setAccountId} />
        </div>
        <RebalanceInputForm
          theses={theses}
          trimLeg={trimLeg}
          addLeg={addLeg}
          loading={loading}
          error={error}
          onTrimLeg={setTrimLeg}
          onAddLeg={setAddLeg}
          onSubmit={() => void handlePreview()}
        />
      </section>
      {result ? <RebalancePreviewResult data={result} /> : null}
    </div>
  );
}
