import type { LedgerPrefill } from "@kanon/core";
import type { LedgerTxInput } from "../../lib/inbox-ledger-api";

export type LedgerAction = LedgerTxInput["action"];

export const ACTION_LABELS: ReadonlyArray<[LedgerAction, string]> = [
  ["buy", "买入"],
  ["sell", "卖出"],
  ["dividend", "股息"],
  ["deposit", "入金"],
  ["withdraw", "出金"],
];

export const CASH_ACTIONS = new Set<LedgerAction>(["deposit", "withdraw"]);
export const AMOUNT_ACTIONS = new Set<LedgerAction>(["deposit", "withdraw", "dividend"]);

export interface TxDraft {
  action: LedgerAction;
  ticker: string;
  qty: string;
  price: string;
  fees: string;
  fx: string;
  tradeDate: string;
}

export interface LedgerThesisRef {
  id: string;
  ticker: string;
}

export function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseOptionalPositive(raw: string): number | undefined | null {
  if (!raw.trim()) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function validateDraftNumbers(
  draft: TxDraft,
): { qty: number; price: number; fees: number; fx: number | undefined } | string {
  const qty = Number(draft.qty);
  const price = AMOUNT_ACTIONS.has(draft.action) ? 1 : Number(draft.price);
  const fees = draft.fees.trim() ? Number(draft.fees) : 0;
  const fx = parseOptionalPositive(draft.fx);
  if (!Number.isFinite(qty) || qty <= 0) return "请输入大于 0 的数量或金额";
  if (!Number.isFinite(price) || price <= 0) return "请输入大于 0 的成交价";
  if (!Number.isFinite(fees) || fees < 0) return "手续费不能为负数";
  if (fx === null) return "汇率必须大于 0";
  return { qty, price, fees, fx };
}

export function buildPayload(
  accountId: string,
  draft: TxDraft,
  thesisId: string | null,
): { ok: true; payload: LedgerTxInput } | { ok: false; error: string } {
  const nums = validateDraftNumbers(draft);
  if (typeof nums === "string") return { ok: false, error: nums };
  const ticker = CASH_ACTIONS.has(draft.action) ? "CASH" : draft.ticker.trim().toUpperCase();
  if (!ticker) return { ok: false, error: "请输入标的代码" };
  return {
    ok: true,
    payload: {
      accountId,
      ticker,
      action: draft.action,
      quantity: nums.qty,
      price: nums.price,
      fees: nums.fees,
      tradeDate: draft.tradeDate || todayDateInput(),
      thesisId: ticker === "CASH" ? null : thesisId,
      ...(nums.fx !== undefined ? { fxToBase: nums.fx } : {}),
    },
  };
}

const EMPTY_DRAFT: TxDraft = {
  action: "buy",
  ticker: "",
  qty: "",
  price: "",
  fees: "",
  fx: "",
  tradeDate: "",
};

/** 「已执行」 from a discipline alert opens the form with the alert's ticker (and rule-defined side). */
export function initialDraft(prefill?: LedgerPrefill | null): TxDraft {
  const base = { ...EMPTY_DRAFT, tradeDate: todayDateInput() };
  if (!prefill) return base;
  return { ...base, ticker: prefill.ticker, action: prefill.action ?? base.action };
}
