import type { LedgerAction } from "../../db/schema";
import { roundTo } from "../valuation-scenarios";

const CASH_EPS = 0.005;

export interface ReplayTxInput {
  id: string;
  ticker: string;
  action: LedgerAction;
  quantity: number;
  price: number;
  fees: number;
  tradeDate: string;
  createdAtMs: number;
  isOpeningBalance?: boolean;
  tradeCurrency?: string | null;
  fxToBase?: number | null;
  reversesTxId?: string | null;
}

export interface SplitActionInput {
  exDate: string;
  ratio: number;
}

export interface LedgerReplayFailure {
  ok: false;
  code: "INSUFFICIENT_CASH" | "CASH_PATH_NEGATIVE" | "SHORT_SELL_BLOCKED";
  message: string;
  failDate: string;
  ticker?: string;
  minCash?: number;
}

export function resolveTxFxToBase(tx: Pick<ReplayTxInput, "id" | "fxToBase">): number {
  if (tx.fxToBase === null || tx.fxToBase === undefined) return 1;
  if (!Number.isFinite(tx.fxToBase) || tx.fxToBase <= 0) {
    throw new Error(`Invalid fxToBase on transaction ${tx.id}`);
  }
  return tx.fxToBase;
}

export function computeTxCashDelta(tx: ReplayTxInput): number {
  const fx = resolveTxFxToBase(tx);
  if (tx.action === "withdraw" || tx.action === "buy") {
    return -(tx.quantity * tx.price + tx.fees) * fx;
  }
  return (tx.quantity * tx.price - tx.fees) * fx;
}

function buildCashPathFailure(
  cash: number,
  tradeDate: string,
  isTailOverdraft: boolean,
): LedgerReplayFailure {
  const finite = Number.isFinite(cash);
  const shown = finite ? cash.toFixed(2) : String(cash);
  return {
    ok: false,
    code: isTailOverdraft ? "INSUFFICIENT_CASH" : "CASH_PATH_NEGATIVE",
    failDate: tradeDate,
    minCash: finite ? roundTo(cash, 2) : undefined,
    message: isTailOverdraft
      ? `零杠杆现金拦截：可用现金不足，严禁产生负现金余额（将降至 $${shown}）。`
      : `零杠杆资金路径拦截：${tradeDate} 将产生负现金余额 $${shown}（严禁倒填交易造成历史透支）。`,
  };
}

export function nextCashBalance(cash: number, delta: number) {
  return roundTo(cash + delta, 4);
}

export function validateFullCashPath(
  sorted: readonly ReplayTxInput[],
): LedgerReplayFailure | number {
  let cash = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const tx = sorted[i];
    if (!tx) continue;
    const delta = computeTxCashDelta(tx);
    cash = nextCashBalance(cash, delta);
    if (!Number.isFinite(delta) || !Number.isFinite(cash) || cash <= -CASH_EPS) {
      return buildCashPathFailure(cash, tx.tradeDate, i === sorted.length - 1);
    }
  }
  return cash;
}

const SAME_DAY_ACTION_RANK: Record<LedgerAction, number> = {
  deposit: 0,
  dividend: 1,
  sell: 2,
  buy: 3,
  withdraw: 4,
};

const SHARE_RELATIVE_TOLERANCE = 1e-12;

export function remainingShares(held: number, sold: number): number {
  return held - sold <= held * SHARE_RELATIVE_TOLERANCE ? 0 : held - sold;
}

export function filterActiveReplayTxs<T extends { id: string; reversesTxId?: string | null }>(
  txs: readonly T[],
): T[] {
  const reversedIds = new Set<string>();
  for (const tx of txs) {
    if (tx.reversesTxId) reversedIds.add(tx.reversesTxId);
  }
  return txs.filter((tx) => !tx.reversesTxId && !reversedIds.has(tx.id));
}

function compareReplayTxs(a: ReplayTxInput, b: ReplayTxInput): number {
  return (
    Number(Boolean(b.isOpeningBalance)) - Number(Boolean(a.isOpeningBalance)) ||
    a.tradeDate.localeCompare(b.tradeDate) ||
    SAME_DAY_ACTION_RANK[a.action] - SAME_DAY_ACTION_RANK[b.action] ||
    a.createdAtMs - b.createdAtMs ||
    a.id.localeCompare(b.id)
  );
}

const tickerKey = (tx: ReplayTxInput) => tx.ticker.trim().toUpperCase();
const dayKey = (tx: ReplayTxInput) => `${tx.isOpeningBalance ? 1 : 0}|${tx.tradeDate}`;

class ShareTracker {
  private readonly held = new Map<string, number>();
  private readonly applied = new Map<string, Set<string>>();

  constructor(private readonly splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>) {}

  enterDay(date: string) {
    for (const [ticker, qty] of this.held) {
      const done = this.applied.get(ticker) ?? new Set<string>();
      this.applied.set(ticker, done);
      let next = qty;
      for (const sp of this.splitsByTicker.get(ticker) ?? []) {
        if (sp.exDate > date || done.has(sp.exDate) || !(sp.ratio > 0)) continue;
        next *= sp.ratio;
        done.add(sp.exDate);
      }
      this.held.set(ticker, next);
    }
  }

  covers(tx: ReplayTxInput): boolean {
    return remainingShares(tx.quantity, this.held.get(tickerKey(tx)) ?? 0) === 0;
  }

  apply(tx: ReplayTxInput) {
    const ticker = tickerKey(tx);
    const qty = this.held.get(ticker) ?? 0;
    if (tx.action === "buy") {
      if (!this.held.has(ticker)) this.markSplitsBefore(ticker, tx.tradeDate);
      this.held.set(ticker, qty + tx.quantity);
    } else if (tx.action === "sell") {
      this.held.set(ticker, remainingShares(qty, tx.quantity));
    }
  }

  private markSplitsBefore(ticker: string, date: string) {
    const done = new Set<string>();
    for (const sp of this.splitsByTicker.get(ticker) ?? []) {
      if (sp.exDate <= date) done.add(sp.exDate);
    }
    this.applied.set(ticker, done);
  }
}

function orderDay<T extends ReplayTxInput>(day: readonly T[], shares: ShareTracker): T[] {
  const boughtToday = new Set(day.filter((t) => t.action === "buy").map(tickerKey));
  const out: T[] = [];
  const deferred: T[] = [];
  const flushDeferred = () => {
    for (const sell of deferred.splice(0)) {
      shares.apply(sell);
      out.push(sell);
    }
  };
  for (const tx of day) {
    if (tx.action === "sell" && boughtToday.has(tickerKey(tx)) && !shares.covers(tx)) {
      deferred.push(tx);
      continue;
    }
    if (tx.action === "withdraw") flushDeferred();
    shares.apply(tx);
    out.push(tx);
  }
  flushDeferred();
  return out;
}

export function sortReplayTxs<T extends ReplayTxInput>(
  txs: readonly T[],
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]> = new Map(),
): T[] {
  const sorted = filterActiveReplayTxs(txs).sort(compareReplayTxs);
  const shares = new ShareTracker(splitsByTicker);
  const out: T[] = [];
  for (let i = 0; i < sorted.length; ) {
    const first = sorted[i] as T;
    let end = i + 1;
    while (end < sorted.length && dayKey(sorted[end] as T) === dayKey(first)) end += 1;
    shares.enterDay(first.tradeDate);
    out.push(...orderDay(sorted.slice(i, end), shares));
    i = end;
  }
  return out;
}
