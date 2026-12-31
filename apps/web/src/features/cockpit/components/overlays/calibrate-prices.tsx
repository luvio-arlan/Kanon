"use client";

import {
  calibrationChoice,
  computePriceDelta,
  formatPct,
  MARKET_PROVIDER_LICENSES,
  type MarketQuoteSnapshot,
  matchesPriceChoice,
  PRICE_CHOICE_LABEL,
  type PriceChoice,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import { Button, cn, DialogModal, formatQuotePrice } from "@kanon/ui";
import { IconArrowRight, IconCheck, IconRefresh } from "@tabler/icons-react";
import { useState } from "react";
import { quoteStamp } from "@/shared/lib/fetch-market-quotes";
import type { LiveMarketQuotesState } from "../../lib/use-live-market-quotes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theses: ThesisDetail[];
  market: LiveMarketQuotesState;
  saving: boolean;
  onConfirm: (choices: PriceChoice[]) => Promise<void>;
}

function differences(theses: ThesisDetail[], quotes: Record<string, MarketQuoteSnapshot>) {
  return theses
    .flatMap((row) => {
      const quote = quotes[row.ticker];
      if (row.status !== "active" || !quote) return [];
      const choice = calibrationChoice(row, quote, "extended");
      if (!choice) return [];
      const { changePct: delta } = computePriceDelta(choice.price, row.currentPrice);
      return delta === null ? [] : [{ row, quote, choice, delta }];
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

type Change = ReturnType<typeof differences>[number];

function PriceCheck({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-strong",
        selected && "border-ink-primary bg-ink-primary text-surface",
      )}
    >
      {selected ? <IconCheck size={13} stroke={1.5} /> : null}
    </span>
  );
}

function PriceLine({
  item,
  selected,
  disabled,
  toggle,
}: {
  item: Change;
  selected: boolean;
  disabled: boolean;
  toggle: () => void;
}) {
  const { row, choice, delta, quote } = item;
  const currency = resolveThesisCurrency(row);
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={toggle}
      className="flex w-full cursor-pointer items-center gap-3 rounded-control px-2 py-3 text-left text-sm text-ink-primary transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-coral disabled:cursor-default aria-pressed:bg-titanium-subtle"
    >
      <PriceCheck selected={selected} />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-semibold">{row.ticker}</span>
          <span className="flex flex-wrap items-center gap-1.5 font-figure tabular-nums">
            <span className="text-ink-muted">{formatQuotePrice(row.currentPrice, currency)}</span>
            <IconArrowRight stroke={1.5} aria-hidden size={13} className="text-ink-muted" />
            <span className="font-medium">{formatQuotePrice(choice.price, currency)}</span>
            <span
              className={cn(
                "text-xs",
                Math.abs(delta) > 50 ? "text-status-warn" : "text-ink-secondary",
              )}
            >
              {formatPct(delta, 1, { signed: true })}
            </span>
          </span>
        </span>
        <span className="flex flex-wrap justify-between gap-x-2 text-xs text-ink-muted">
          <span>
            {PRICE_CHOICE_LABEL[choice.basis]} ·{" "}
            {MARKET_PROVIDER_LICENSES[choice.source].displayName}
          </span>
          <span>{quoteStamp(quote)}</span>
        </span>
      </span>
    </button>
  );
}

type ListProps = Props & {
  items: Change[];
  selected: PriceChoice[];
  onSelect: (next: PriceChoice[]) => void;
};

function PriceActions({ items, selected, onSelect, market, saving }: ListProps) {
  const all = items.length > 0 && selected.length === items.length;
  const disabled = saving || market.loading;
  const refresh = () => {
    onSelect([]);
    void market.refresh(true);
  };
  return (
    <div className="flex items-center justify-between gap-2 pb-2 text-xs text-ink-muted">
      <span aria-live="polite">
        {selected.length} / {items.length} 项差异已选
      </span>
      <div className="flex items-center gap-1">
        <Button size="xs" variant="ghost" disabled={disabled} onClick={refresh}>
          <IconRefresh
            stroke={1.5}
            size={14}
            className={market.loading ? "animate-spin" : undefined}
          />
          刷新
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={disabled || !items.length}
          onClick={() => onSelect(all ? [] : items.map((i) => i.choice))}
        >
          {all ? "取消全选" : "全选"}
        </Button>
      </div>
    </div>
  );
}

function PriceList(p: ListProps) {
  const { items, selected, onSelect, market, saving } = p;
  const disabled = saving || market.loading;
  return (
    <>
      <PriceActions {...p} />
      {items.length ? (
        items.map((item) => {
          const id = item.row.id;
          const active = selected.some((c) => c.thesisId === id);
          const next = () =>
            onSelect(
              active ? selected.filter((c) => c.thesisId !== id) : [...selected, item.choice],
            );
          return (
            <PriceLine key={id} item={item} selected={active} disabled={disabled} toggle={next} />
          );
        })
      ) : (
        <p className="py-8 text-center text-sm text-ink-secondary" role="status">
          {market.loading ? "正在核对行情…" : market.error || "暂无可校准的报价差异"}
        </p>
      )}
    </>
  );
}

export default function CalibratePrices(p: Props) {
  const [choices, setChoices] = useState<PriceChoice[]>([]);
  const items = differences(p.theses, p.market.quotes);
  const selected = choices.filter((c) => items.some((i) => matchesPriceChoice(c, i.choice)));
  const close = () => {
    if (p.saving) return;
    setChoices([]);
    p.onOpenChange(false);
  };
  const confirm = async () => {
    await p.onConfirm(selected);
    setChoices([]);
  };
  return (
    <DialogModal
      open={p.open}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="批量校准参考价"
      subtitle="勾选要更新的个人档案。保存前若报价或档案有变，自动跳过该项。"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={p.saving}>
            取消
          </Button>
          <Button
            variant="titanium"
            onClick={confirm}
            loading={p.saving}
            disabled={!selected.length || p.market.loading || p.saving}
          >
            {selected.length ? `采用 ${selected.length} 个报价` : "采用所选报价"}
          </Button>
        </>
      }
    >
      <PriceList {...p} items={items} selected={selected} onSelect={setChoices} />
    </DialogModal>
  );
}
