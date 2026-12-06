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

export interface LedgerReplayFailure {
  ok: false;
  code: "INSUFFICIENT_CASH" | "CASH_PATH_NEGATIVE" | "SHORT_SELL_BLOCKED";
  message: string;
  failDate: string;
  ticker?: string;
  minCash?: number;
}

/**
 * Trade-currency → account-base multiplier. Absent `fxToBase` means the trade is already in base currency:
 * persisted rows always carry an explicit rate (`chk_tx_fx`), and legacy NULL-rate accounts are gated upstream
 * as `currency_unconfirmed` (V0-4). A present-but-invalid rate throws instead of silently becoming 1.
 */
export function resolveTxFxToBase(tx: Pick<ReplayTxInput, "id" | "fxToBase">): number {
  if (tx.fxToBase === null || tx.fxToBase === undefined) return 1;
  if (!Number.isFinite(tx.fxToBase) || tx.fxToBase <= 0) {
    throw new Error(`Invalid fxToBase on transaction ${tx.id}`);
  }
  return tx.fxToBase;
}

/** Computes net cash delta in account base currency for a single transaction (U1-1). */
export function computeTxCashDelta(tx: ReplayTxInput): number {
  const fx = resolveTxFxToBase(tx);
  if (tx.action === "deposit" || tx.action === "dividend") {
    return (tx.quantity * tx.price - tx.fees) * fx;
  }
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

/** Validates chronological cash path C_k >= -0.005 across all transactions in O(n) (S0). */
export function validateFullCashPath(sorted: readonly ReplayTxInput[]): LedgerReplayFailure | null {
  let cash = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const tx = sorted[i];
    if (!tx) continue;
    const delta = computeTxCashDelta(tx);
    cash = roundTo(cash + delta, 4);
    if (!Number.isFinite(delta) || !Number.isFinite(cash) || cash < -CASH_EPS) {
      return buildCashPathFailure(cash, tx.tradeDate, i === sorted.length - 1);
    }
  }
  return null;
}
