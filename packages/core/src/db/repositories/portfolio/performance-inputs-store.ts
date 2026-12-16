import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { todayIsoUtc } from "../../../contracts/workflow-contracts";
import {
  type CashDividendEvent,
  type CloseBarPoint,
  type ReplayTxInput,
  type SplitActionInput,
  splitsReflectedInBars,
  staleCloseCutoffs,
} from "../../../math/performance";
import type { KanonDb } from "../../bootstrap";
import {
  corporateActionsTable,
  portfolioAccountsTable,
  priceBarsDailyTable,
  securitiesTable,
  transactionsTable,
} from "../../schema";
import { normalizeCanonicalTicker } from "../enterprise/ic-and-compliance-store";

export interface LoadedMarketData {
  barsByTicker: Map<string, CloseBarPoint[]>;
  splitsByTicker: Map<string, SplitActionInput[]>;
  dividendsByTicker: Map<string, CashDividendEvent[]>;
  spyBars: CloseBarPoint[];
  spyDividends: CashDividendEvent[];
  latestCloseByTicker: Map<string, number>;
}

function indexBarRows(
  barRows: ReadonlyArray<{ securityId: string; barDate: string; close: number }>,
  tickerById: ReadonlyMap<string, string>,
) {
  const barsByTicker = new Map<string, CloseBarPoint[]>();
  const latestCloseByTicker = new Map<string, number>();
  for (const r of barRows) {
    const ticker = tickerById.get(r.securityId);
    if (!ticker || !Number.isFinite(r.close) || r.close <= 0) continue;
    const arr = barsByTicker.get(ticker) ?? [];
    arr.push({ barDate: r.barDate, close: r.close });
    barsByTicker.set(ticker, arr);
    latestCloseByTicker.set(ticker, r.close);
  }
  return { barsByTicker, latestCloseByTicker };
}

function indexActionRows(
  actionRows: ReadonlyArray<{
    securityId: string;
    exDate: string;
    kind: string;
    ratio: number | null;
    amount: number | null;
  }>,
  tickerById: ReadonlyMap<string, string>,
) {
  const splitsByTicker = new Map<string, SplitActionInput[]>();
  const dividendsByTicker = new Map<string, CashDividendEvent[]>();
  for (const a of actionRows) {
    const ticker = tickerById.get(a.securityId);
    if (!ticker) continue;
    if (a.kind === "split" && a.ratio && a.ratio > 0) {
      const arr = splitsByTicker.get(ticker) ?? [];
      arr.push({ exDate: a.exDate, ratio: a.ratio });
      splitsByTicker.set(ticker, arr);
    } else if (a.kind === "dividend" && a.amount && a.amount > 0) {
      const arr = dividendsByTicker.get(ticker) ?? [];
      arr.push({ exDate: a.exDate, amount: a.amount });
      dividendsByTicker.set(ticker, arr);
    }
  }
  return { splitsByTicker, dividendsByTicker };
}

function queryBarsAndActions(tx: KanonDb, secIds: readonly string[], barsFromDate?: string) {
  return Promise.all([
    tx
      .select({
        securityId: priceBarsDailyTable.securityId,
        barDate: priceBarsDailyTable.barDate,
        close: priceBarsDailyTable.close,
      })
      .from(priceBarsDailyTable)
      .where(
        and(
          inArray(priceBarsDailyTable.securityId, [...secIds]),
          barsFromDate ? gte(priceBarsDailyTable.barDate, barsFromDate) : undefined,
        ),
      )
      .orderBy(asc(priceBarsDailyTable.barDate)),
    tx
      .select()
      .from(corporateActionsTable)
      .where(inArray(corporateActionsTable.securityId, [...secIds]))
      .orderBy(asc(corporateActionsTable.exDate)),
  ]);
}

const PRIMARY_US_MICS = new Set(["XNAS", "XNYS", "ARCX", "BATS"]);

interface SecurityCandidate {
  id: string;
  ticker: string;
  cik: string | null;
  exchangeMic: string;
  isActive: boolean;
}

function rankSecurityCandidate(row: SecurityCandidate): number {
  const activeScore = row.isActive ? 8 : 0;
  const cikScore = row.cik ? 4 : 0;
  const micScore = PRIMARY_US_MICS.has(row.exchangeMic.toUpperCase()) ? 2 : 0;
  return activeScore + cikScore + micScore;
}

function selectPrimarySecurityByTicker(rows: readonly SecurityCandidate[]): Map<string, string> {
  const bestByTicker = new Map<string, SecurityCandidate>();
  for (const row of rows) {
    const key = normalizeCanonicalTicker(row.ticker);
    const current = bestByTicker.get(key);
    if (!current) {
      bestByTicker.set(key, row);
      continue;
    }
    const diff = rankSecurityCandidate(row) - rankSecurityCandidate(current);
    if (diff > 0 || (diff === 0 && row.id.localeCompare(current.id) < 0)) {
      bestByTicker.set(key, row);
    }
  }
  const tickerById = new Map<string, string>();
  for (const [ticker, row] of bestByTicker) {
    tickerById.set(row.id, ticker);
  }
  return tickerById;
}

function emptyLoadedMarketData(): LoadedMarketData {
  return {
    barsByTicker: new Map(),
    splitsByTicker: new Map(),
    dividendsByTicker: new Map(),
    spyBars: [],
    spyDividends: [],
    latestCloseByTicker: new Map(),
  };
}

export async function loadUnadjustedMarketDataForTickers(
  tx: KanonDb,
  tickers: readonly string[],
  barsFromDate?: string,
  ledgerTrades: readonly Pick<ReplayTxInput, "ticker" | "action" | "tradeDate">[] = [],
): Promise<LoadedMarketData> {
  const unique = [
    ...new Set(["SPY", ...tickers.map(normalizeCanonicalTicker).filter((t) => t && t !== "CASH")]),
  ];
  const secs = await tx
    .select({
      id: securitiesTable.id,
      ticker: securitiesTable.ticker,
      cik: securitiesTable.cik,
      exchangeMic: securitiesTable.exchangeMic,
      isActive: securitiesTable.isActive,
    })
    .from(securitiesTable)
    .where(inArray(securitiesTable.ticker, unique));
  if (secs.length === 0) return emptyLoadedMarketData();
  const tickerById = selectPrimarySecurityByTicker(secs);
  const [barRows, actionRows] = await queryBarsAndActions(tx, [...tickerById.keys()], barsFromDate);
  const { barsByTicker, latestCloseByTicker } = indexBarRows(barRows, tickerById);
  const { splitsByTicker: allSplits, dividendsByTicker } = indexActionRows(actionRows, tickerById);
  const splitsByTicker = splitsReflectedInBars(
    barsByTicker,
    allSplits,
    todayIsoUtc(),
    ledgerTrades,
  );
  for (const ticker of staleCloseCutoffs(barsByTicker, splitsByTicker).keys()) {
    latestCloseByTicker.delete(ticker);
  }
  return {
    barsByTicker,
    splitsByTicker,
    dividendsByTicker,
    spyBars: barsByTicker.get("SPY") ?? [],
    spyDividends: dividendsByTicker.get("SPY") ?? [],
    latestCloseByTicker,
  };
}

export async function loadTenantAccountAndTransactions(
  tx: KanonDb,
  userId: string,
  accountId?: string | null,
) {
  const accounts = await tx
    .select()
    .from(portfolioAccountsTable)
    .where(eq(portfolioAccountsTable.userId, userId))
    .orderBy(asc(portfolioAccountsTable.createdAt));
  const account = accountId ? accounts.find((a) => a.id === accountId) : accounts[0];
  if (!account) return { account: null, transactions: [] };
  const transactions = await tx
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.accountId, account.id))
    .orderBy(asc(transactionsTable.tradeDate), asc(transactionsTable.createdAt));
  return { account, transactions };
}
