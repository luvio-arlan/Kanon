import type {
  BacktestCosts,
  BacktestMarketData,
  EngineDay,
  EngineRun,
  EngineTotals,
  PitFundamentalSnapshot,
  StrategyDay,
  StrategyDecision,
  StrategyRunner,
} from "./types";

interface Book {
  cash: number;
  shares: number;
  totals: EngineTotals;
}

const DUST = 1e-9;

/** Buys with at most `budget` of cash; commission and slippage come out of the same budget. */
function buy(book: Book, price: number, budget: number, costs: BacktestCosts): void {
  const spend = Math.min(budget, book.cash);
  if (spend <= DUST) return;
  const s = costs.slippageBps / 10_000;
  const c = costs.commissionBps / 10_000;
  const fill = price * (1 + s);
  const qty = spend / (fill * (1 + c));
  book.cash -= spend;
  book.shares += qty;
  book.totals.commission += qty * fill * c;
  book.totals.slippage += qty * price * s;
  book.totals.tradedNotional += qty * price;
  book.totals.trades += 1;
}

/** Sells at most the shares held: the engine can never go short. */
function sell(book: Book, price: number, quantity: number, costs: BacktestCosts): void {
  const qty = Math.min(quantity, book.shares);
  if (qty <= DUST) return;
  const s = costs.slippageBps / 10_000;
  const c = costs.commissionBps / 10_000;
  const proceeds = qty * price * (1 - s);
  book.shares -= qty;
  book.cash += proceeds * (1 - c);
  book.totals.commission += proceeds * c;
  book.totals.slippage += qty * price * s;
  book.totals.tradedNotional += qty * price;
  book.totals.trades += 1;
}

function execute(
  book: Book,
  price: number,
  decision: StrategyDecision,
  costs: BacktestCosts,
): void {
  if (!decision) return;
  if (decision.type === "buy_notional") {
    buy(book, price, decision.amount, costs);
    return;
  }
  const holding = book.shares * price;
  const target =
    decision.type === "target_weight"
      ? Math.min(1, Math.max(0, decision.weight)) * (book.cash + holding)
      : Math.max(0, decision.value);
  const delta = target - holding;
  if (Math.abs(delta) <= DUST * Math.max(1, target)) return;
  if (delta > 0) buy(book, price, delta, costs);
  else if (decision.type === "target_weight" || decision.allowSell) {
    sell(book, price, -delta / price, costs);
  }
}

/** Moves the cursor past every event dated on or before `date`, returning the events passed. */
function takeDue<T>(events: readonly T[], cursor: { i: number }, isDue: (e: T) => boolean): T[] {
  const due: T[] = [];
  while (cursor.i < events.length && isDue(events[cursor.i] as T)) {
    due.push(events[cursor.i] as T);
    cursor.i += 1;
  }
  return due;
}

function emptyTotals(): EngineTotals {
  return {
    commission: 0,
    slippage: 0,
    dividends: 0,
    contributions: 0,
    tradedNotional: 0,
    trades: 0,
  };
}

const byKey =
  <T>(key: (e: T) => string) =>
  (a: T, b: T) =>
    key(a).localeCompare(key(b));

interface LoopState {
  book: Book;
  splits: BacktestMarketData["splits"];
  dividends: BacktestMarketData["dividends"];
  fundamentals: readonly PitFundamentalSnapshot[];
  cursors: { split: { i: number }; div: { i: number }; fund: { i: number } };
  visible: PitFundamentalSnapshot | null;
  prevNav: number;
}

function applyCorporateActions(st: LoopState, date: string): number {
  for (const sp of takeDue(st.splits, st.cursors.split, (e) => e.exDate <= date)) {
    st.book.shares *= sp.ratio;
  }
  let dividendCash = 0;
  for (const dv of takeDue(st.dividends, st.cursors.div, (e) => e.exDate <= date)) {
    dividendCash += st.book.shares * dv.amount;
  }
  st.book.cash += dividendCash;
  st.book.totals.dividends += dividendCash;
  const seen = takeDue(st.fundamentals, st.cursors.fund, (e) => e.filedAt < date);
  st.visible = seen[seen.length - 1] ?? st.visible;
  return dividendCash;
}

function stepDay(
  st: LoopState,
  bar: BacktestMarketData["bars"][number],
  index: number,
  params: { strategy: StrategyRunner; initialCapital: number; costs: BacktestCosts },
): EngineDay {
  const { book } = st;
  const dividendCash = applyCorporateActions(st, bar.date);
  const ctx = (): StrategyDay => ({
    index,
    date: bar.date,
    price: bar.close,
    cash: book.cash,
    shares: book.shares,
    fundamentals: st.visible,
  });
  const contribution = Math.max(0, params.strategy.contribution(ctx()));
  const flow = (index === 0 ? params.initialCapital : 0) + contribution;
  book.cash += flow;
  book.totals.contributions += contribution;
  if (params.costs.reinvestDividends && dividendCash > 0) {
    buy(book, bar.close, dividendCash, params.costs);
  }
  execute(book, bar.close, params.strategy.decide(ctx()), params.costs);
  const nav = book.cash + book.shares * bar.close;
  const base = st.prevNav + flow;
  st.prevNav = nav;
  return { date: bar.date, nav, flow, ret: base > DUST ? nav / base - 1 : 0 };
}

/**
 * Daily event loop, all fills at the close: splits → dividends (DRIP optional) → contributions →
 * strategy decision → costed order. Fundamentals are visible only strictly after `filedAt`.
 */
export function runBacktestEngine(params: {
  market: BacktestMarketData;
  strategy: StrategyRunner;
  initialCapital: number;
  costs: BacktestCosts;
}): EngineRun {
  const { market } = params;
  const st: LoopState = {
    book: { cash: 0, shares: 0, totals: emptyTotals() },
    splits: [...market.splits].sort(byKey((e) => e.exDate)),
    dividends: [...market.dividends].sort(byKey((e) => e.exDate)),
    fundamentals: [...market.fundamentals].sort(byKey((e) => e.filedAt)),
    cursors: { split: { i: 0 }, div: { i: 0 }, fund: { i: 0 } },
    visible: null,
    prevNav: 0,
  };
  const days = market.bars.map((bar, index) => stepDay(st, bar, index, params));
  return { days, totals: st.book.totals, finalShares: st.book.shares, finalCash: st.book.cash };
}
