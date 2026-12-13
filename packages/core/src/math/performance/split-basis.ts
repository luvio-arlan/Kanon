import type { CloseBarPoint } from "./benchmark-tr";
import type { ReplayTxInput, SplitActionInput } from "./ledger-replay";

export function computeSplitBasisFactor(
  tradeDate: string,
  splits: readonly SplitActionInput[],
): number {
  let factor = 1;
  for (const sp of splits) {
    if (sp.exDate > tradeDate && Number.isFinite(sp.ratio) && sp.ratio > 0) {
      factor *= sp.ratio;
    }
  }
  return factor;
}

export function normalizeTxToBasis(
  tx: ReplayTxInput,
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>,
): ReplayTxInput {
  if (tx.action !== "buy" && tx.action !== "sell") return tx;
  const ticker = tx.ticker.trim().toUpperCase();
  const splits = splitsByTicker.get(ticker);
  if (!splits?.length) return tx;
  const factor = computeSplitBasisFactor(tx.tradeDate, splits);
  if (Math.abs(factor - 1) <= 1e-12) return tx;
  return {
    ...tx,
    quantity: tx.quantity * factor,
    price: tx.price / factor,
  };
}

export function normalizeTransactionsToSplitBasis(
  transactions: readonly ReplayTxInput[],
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>,
): ReplayTxInput[] {
  return transactions.map((tx) => normalizeTxToBasis(tx, splitsByTicker));
}

function findSplitBoundaryCloses(
  bars: readonly CloseBarPoint[],
  exDate: string,
): { prevClose: number; exClose: number } | null {
  let prevClose: number | null = null;
  for (const b of bars) {
    if (!Number.isFinite(b.close) || b.close <= 0) continue;
    if (b.barDate < exDate) {
      prevClose = b.close;
      continue;
    }
    return prevClose !== null ? { prevClose, exClose: b.close } : null;
  }
  return null;
}

function hasCliffAtSplit(bars: readonly CloseBarPoint[], split: SplitActionInput): boolean {
  if (!Number.isFinite(split.ratio) || split.ratio <= 0 || Math.abs(split.ratio - 1) < 0.05) {
    return false;
  }
  const boundary = findSplitBoundaryCloses(bars, split.exDate);
  if (!boundary) return false;
  const logJump = Math.log(boundary.prevClose / boundary.exClose);
  const logSplit = Math.log(split.ratio);
  return Math.abs(logJump - logSplit) < Math.abs(logJump) * 0.5 && Math.abs(logJump) > 0.25;
}

export function detectSplitRebaseCliffs(
  barsByTicker: ReadonlyMap<string, readonly CloseBarPoint[]>,
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>,
): string[] {
  const unRebased: string[] = [];
  for (const [ticker, splits] of splitsByTicker) {
    if (!splits.length) continue;
    const bars = [...(barsByTicker.get(ticker) ?? [])].sort((a, b) =>
      a.barDate.localeCompare(b.barDate),
    );
    if (bars.length < 2) continue;
    if (splits.some((sp) => hasCliffAtSplit(bars, sp))) {
      unRebased.push(ticker);
    }
  }
  return unRebased;
}

type SplitTradeMark = Pick<ReplayTxInput, "ticker" | "action" | "tradeDate">;

const lastBarDateOf = (bars: readonly CloseBarPoint[]) =>
  bars
    .map((b) => b.barDate)
    .sort()
    .at(-1) ?? "";

function lastTradeDateByTicker(trades: readonly SplitTradeMark[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const t of trades) {
    if (t.action !== "buy" && t.action !== "sell") continue;
    const ticker = t.ticker.trim().toUpperCase();
    if (t.tradeDate > (out.get(ticker) ?? "")) out.set(ticker, t.tradeDate);
  }
  return out;
}

export function splitsReflectedInBars(
  barsByTicker: ReadonlyMap<string, readonly CloseBarPoint[]>,
  splitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>,
  asOfDate: string,
  trades: readonly SplitTradeMark[] = [],
): Map<string, SplitActionInput[]> {
  const lastTrade = lastTradeDateByTicker(trades);
  const out = new Map<string, SplitActionInput[]>();
  for (const [ticker, splits] of splitsByTicker) {
    const bars = barsByTicker.get(ticker) ?? [];
    const seenBy = [lastBarDateOf(bars), lastTrade.get(ticker) ?? ""].sort().at(-1) ?? "";
    const reflected = splits.filter(
      (sp) => sp.exDate <= asOfDate && (bars.length === 0 || sp.exDate <= seenBy),
    );
    if (reflected.length) out.set(ticker, reflected);
  }
  return out;
}

export function staleCloseCutoffs(
  barsByTicker: ReadonlyMap<string, readonly CloseBarPoint[]>,
  appliedSplitsByTicker: ReadonlyMap<string, readonly SplitActionInput[]>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const [ticker, splits] of appliedSplitsByTicker) {
    const bars = barsByTicker.get(ticker) ?? [];
    if (!bars.length) continue;
    const lastBarDate = lastBarDateOf(bars);
    const cutoff = splits
      .map((sp) => sp.exDate)
      .filter((d) => d > lastBarDate)
      .sort()[0];
    if (cutoff) out.set(ticker, cutoff);
  }
  return out;
}
