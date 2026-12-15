"use client";

import type { ThesisDetail } from "@kanon/core";
import { ActionMenu, Badge, Button, Input } from "@kanon/ui";
import { IconArrowsLeftRight, IconChevronDown } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  apiListPortfolioAccounts,
  apiPreviewRebalance,
  type LedgerAccountSummary,
  type RebalancePreviewData,
  type RebalancePreviewRequest,
} from "../../lib/portfolio-w2-api";
import { RebalancePreviewResult } from "./rebalance-preview-result";

export interface RebalancePreviewPanelProps {
  open: boolean;
  theses: readonly ThesisDetail[];
}

interface LegDraft {
  ticker: string;
  weightPct: string;
}

function buildTrades(trim: LegDraft, add: LegDraft): RebalancePreviewRequest["trades"] | null {
  const trades: RebalancePreviewRequest["trades"] = [];
  const trimTicker = trim.ticker.trim().toUpperCase();
  const trimPct = Number(trim.weightPct);
  if (trimTicker && Number.isFinite(trimPct) && trimPct > 0) {
    trades.push({ ticker: trimTicker, side: "trim", deltaWeightPct: trimPct });
  }
  const addTicker = add.ticker.trim().toUpperCase();
  const addPct = Number(add.weightPct);
  if (addTicker && Number.isFinite(addPct) && addPct > 0) {
    trades.push({ ticker: addTicker, side: "add", deltaWeightPct: addPct });
  }
  return trades.length > 0 ? trades : null;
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

function LegInputRow(p: {
  idPrefix: string;
  label: string;
  draft: LegDraft;
  onChange: (next: LegDraft) => void;
}) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)_116px] items-center gap-2.5">
      <label htmlFor={`${p.idPrefix}-ticker`} className="text-xs font-medium text-ink-secondary">
        {p.label}
      </label>
      <Input
        id={`${p.idPrefix}-ticker`}
        value={p.draft.ticker}
        onChange={(e) => p.onChange({ ...p.draft, ticker: e.target.value.toUpperCase() })}
        placeholder="如 AAPL / 0700.HK"
        className="h-8 font-mono text-xs uppercase"
      />
      <Input
        id={`${p.idPrefix}-weight`}
        aria-label={`${p.label}目标权重百分比`}
        type="number"
        min={0.1}
        max={100}
        step={0.5}
        value={p.draft.weightPct}
        onChange={(e) => p.onChange({ ...p.draft, weightPct: e.target.value })}
        placeholder="权重 %"
        className="h-8 font-mono text-xs tabular-nums"
      />
    </div>
  );
}

function QuickTickerPills({
  theses,
  onPickTrim,
  onPickAdd,
}: {
  theses: readonly ThesisDetail[];
  onPickTrim: (ticker: string) => void;
  onPickAdd: (ticker: string) => void;
}) {
  const candidates = theses.slice(0, 8);
  if (candidates.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-ink-muted">快捷填入：</span>
      {candidates.map((t) => {
        const held = t.currentWeightPct > 0;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => (held ? onPickTrim(t.ticker) : onPickAdd(t.ticker))}
            className="cursor-pointer rounded-pill border border-hairline bg-surface px-2.5 py-0.5 font-mono text-xs text-ink-secondary transition-[border-color,background-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary hover:shadow-button active:bg-muted"
          >
            {held ? "减" : "加"} {t.ticker}
          </button>
        );
      })}
    </div>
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

function RebalanceInputForm(p: {
  theses: readonly ThesisDetail[];
  trimLeg: LegDraft;
  addLeg: LegDraft;
  loading: boolean;
  onTrimLeg: (next: LegDraft) => void;
  onAddLeg: (next: LegDraft) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-2.5 border-y border-hairline py-3.5">
      <LegInputRow
        idPrefix="rebal-trim"
        label="减仓标的"
        draft={p.trimLeg}
        onChange={p.onTrimLeg}
      />
      <LegInputRow idPrefix="rebal-add" label="加仓标的" draft={p.addLeg} onChange={p.onAddLeg} />
      <QuickTickerPills
        theses={p.theses}
        onPickTrim={(ticker) => p.onTrimLeg({ ...p.trimLeg, ticker })}
        onPickAdd={(ticker) => p.onAddLeg({ ...p.addLeg, ticker })}
      />
      <div className="flex items-center justify-end pt-1">
        <Button variant="primary" size="sm" loading={p.loading} onClick={p.onSubmit}>
          {!p.loading ? <IconArrowsLeftRight size={14} stroke={1.5} /> : null}
          <span>预演调仓</span>
        </Button>
      </div>
    </div>
  );
}

export function RebalancePreviewPanel({ open, theses }: RebalancePreviewPanelProps) {
  const { accounts, accountId, setAccountId } = useRebalanceAccounts(open);
  const [trimLeg, setTrimLeg] = useState<LegDraft>({ ticker: "", weightPct: "" });
  const [addLeg, setAddLeg] = useState<LegDraft>({ ticker: "", weightPct: "" });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RebalancePreviewData | null>(null);

  async function handlePreview() {
    const trades = buildTrades(trimLeg, addLeg);
    if (!trades) {
      toast.error("请至少填写一条有效的减仓或加仓标的及权重（%）");
      return;
    }
    setLoading(true);
    const data = await apiPreviewRebalance({ accountId, trades }).finally(() => setLoading(false));
    if (data) setResult(data);
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-ink-muted">减 A 加 B 调仓模拟</h3>
            <Badge variant="titanium">零写入预演</Badge>
          </div>
          <AccountSelector accounts={accounts} accountId={accountId} onSelect={setAccountId} />
        </div>
        <RebalanceInputForm
          theses={theses}
          trimLeg={trimLeg}
          addLeg={addLeg}
          loading={loading}
          onTrimLeg={setTrimLeg}
          onAddLeg={setAddLeg}
          onSubmit={() => void handlePreview()}
        />
      </section>
      {result ? <RebalancePreviewResult data={result} /> : null}
    </div>
  );
}
