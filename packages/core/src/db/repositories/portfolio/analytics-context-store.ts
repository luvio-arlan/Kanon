import {
  type CurrencyCode,
  CurrencyCodeSchema,
  inferCurrencyFromTicker,
} from "../../../contracts/intel/primitives";
import type { ReplayTxInput } from "../../../math/performance";
import type { KanonDb } from "../../bootstrap";
import type { transactionsTable } from "../../schema";
import { normalizeCanonicalTicker } from "../enterprise/ic-and-compliance-store";
import { loadFxRatesHistory } from "./fx-rates-reader";
import {
  type LoadedMarketData,
  loadTenantAccountAndTransactions,
  loadUnadjustedMarketDataForTickers,
} from "./performance-inputs-store";

type TransactionRow = typeof transactionsTable.$inferSelect;

export type AnalyticsTxInput = ReplayTxInput & { thesisId: string | null };

export function toReplayTxInput(t: TransactionRow): AnalyticsTxInput {
  return {
    id: t.id,
    thesisId: t.thesisId,
    ticker: normalizeCanonicalTicker(t.ticker),
    action: t.action,
    quantity: t.quantity,
    price: t.price,
    fees: t.fees,
    tradeCurrency: t.tradeCurrency,
    fxToBase: t.fxToBase,
    reversesTxId: t.reversesTxId,
    tradeDate: t.tradeDate,
    createdAtMs: t.createdAt.getTime(),
    isOpeningBalance: t.externalRef === "opening_balance" && t.id === `tx_open_${t.accountId}`,
  };
}

export type PortfolioAnalyticsContext =
  | { kind: "no_account" }
  | { kind: "currency_unconfirmed"; accountId: string }
  | {
      kind: "ready";
      accountId: string;
      baseCurrency: CurrencyCode;
      transactions: AnalyticsTxInput[];
      market: LoadedMarketData;
      fxRatesByCurrency: Awaited<ReturnType<typeof loadFxRatesHistory>>;
      currencies: CurrencyCode[];
      firstTradeDate: string | null;
    };

function shiftIsoDays(iso: string, delta: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

function collectLedgerCurrencies(
  baseCurrency: CurrencyCode,
  txs: readonly AnalyticsTxInput[],
): CurrencyCode[] {
  const traded = txs.flatMap((t) => {
    const parsed = CurrencyCodeSchema.safeParse(
      t.tradeCurrency ?? inferCurrencyFromTicker(t.ticker) ?? "",
    );
    return parsed.success ? [parsed.data] : [];
  });
  return [...new Set<CurrencyCode>([baseCurrency, ...traded])];
}

export async function loadPortfolioAnalyticsContext(
  tx: KanonDb,
  params: { userId: string; accountId: string | null; minHistoryFromDate?: string },
): Promise<PortfolioAnalyticsContext> {
  const { account, transactions } = await loadTenantAccountAndTransactions(
    tx,
    params.userId,
    params.accountId,
  );
  if (!account) return { kind: "no_account" };
  const base = CurrencyCodeSchema.safeParse(account.baseCurrency.trim().toUpperCase());
  if (account.ledgerInconsistent || !base.success) {
    return { kind: "currency_unconfirmed", accountId: account.id };
  }
  const mapped = transactions.map(toReplayTxInput);
  const firstTradeDate = mapped[0]?.tradeDate ?? null;
  const fromCandidates = [firstTradeDate, params.minHistoryFromDate].filter(
    (d): d is string => typeof d === "string",
  );
  const historyFrom = fromCandidates.length > 0 ? fromCandidates.sort()[0] : undefined;
  const currencies = collectLedgerCurrencies(base.data, mapped);
  const tickers = mapped.map((t) => t.ticker).filter((t) => t !== "CASH");
  const [market, fxRatesByCurrency] = await Promise.all([
    loadUnadjustedMarketDataForTickers(
      tx,
      tickers,
      historyFrom ? shiftIsoDays(historyFrom, -10) : undefined,
      mapped,
    ),
    loadFxRatesHistory(tx, currencies, historyFrom ? shiftIsoDays(historyFrom, -10) : undefined),
  ]);
  return {
    kind: "ready",
    accountId: account.id,
    baseCurrency: base.data,
    transactions: mapped,
    market,
    fxRatesByCurrency,
    currencies,
    firstTradeDate,
  };
}

export async function loadRebalanceMarketAndFxSupplement(
  tx: KanonDb,
  params: {
    ctx: Extract<PortfolioAnalyticsContext, { kind: "ready" }>;
    tickers: readonly string[];
    currencies: readonly CurrencyCode[];
    fromDate: string;
  },
) {
  const shiftedFrom = shiftIsoDays(params.fromDate, -10);
  const missingTickers = params.tickers.filter((t) => !params.ctx.market.barsByTicker.has(t));
  const loadedCurrencies = new Set(params.ctx.currencies);
  const missingCurrencies = [...new Set(params.currencies)].filter(
    (c) => c !== "USD" && !loadedCurrencies.has(c),
  );
  const [extraMarket, extraFx] = await Promise.all([
    missingTickers.length
      ? loadUnadjustedMarketDataForTickers(tx, missingTickers, shiftedFrom)
      : Promise.resolve(null),
    missingCurrencies.length
      ? loadFxRatesHistory(tx, missingCurrencies, shiftedFrom)
      : Promise.resolve(null),
  ]);
  return {
    barsByTicker: new Map([
      ...params.ctx.market.barsByTicker,
      ...(extraMarket?.barsByTicker ?? []),
    ]),
    dividendsByTicker: new Map([
      ...params.ctx.market.dividendsByTicker,
      ...(extraMarket?.dividendsByTicker ?? []),
    ]),
    fxRatesByCurrency: new Map([...params.ctx.fxRatesByCurrency, ...(extraFx ?? [])]),
  };
}
