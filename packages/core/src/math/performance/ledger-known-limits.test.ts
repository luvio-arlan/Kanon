import { describe, expect, it } from "vitest";
import { buildDecisionEpisodes } from "../attribution/episodes";
import { computeLedgerPortfolioWeights } from "../risk/ledger-weights";
import {
  buildPortfolioPerformanceSeries,
  type ReplayTxInput,
  replayLedgerTransactions,
  splitsReflectedInBars,
  staleCloseCutoffs,
} from "./index";

const deposit: ReplayTxInput = {
  id: "dep",
  ticker: "CASH",
  action: "deposit",
  quantity: 10_000,
  price: 1,
  fees: 0,
  tradeDate: "2025-03-03",
  createdAtMs: 1,
};
const trade = (over: Partial<ReplayTxInput>): ReplayTxInput => ({
  id: "t",
  ticker: "NVDA",
  action: "buy",
  quantity: 10,
  price: 100,
  fees: 0,
  tradeDate: "2025-03-04",
  createdAtMs: 10,
  ...over,
});
const noSplits = new Map();

describe("same-day round trips", () => {
  it("settles an intraday buy-then-sell with no prior position", () => {
    const buy = trade({ id: "buy", createdAtMs: 10 });
    const sell = trade({ id: "sell", action: "sell", price: 110, createdAtMs: 20 });
    const res = replayLedgerTransactions({
      transactions: [deposit, sell, buy],
      splitsByTicker: noSplits,
    });
    expect(res).toMatchObject({ ok: true, cashBalance: 10_100, openLots: [] });
    expect(res.ok && res.realizedPnlByTxId.get("sell")).toBe(100);
  });

  it("tops up a short prior position before an oversized same-day sale", () => {
    const old = trade({ id: "old", quantity: 5, tradeDate: "2025-03-03" });
    const add = trade({ id: "add", quantity: 10, price: 120 });
    const sell = trade({ id: "sell", action: "sell", quantity: 12, price: 130 });
    const res = replayLedgerTransactions({
      transactions: [deposit, old, add, sell],
      splitsByTicker: noSplits,
    });
    expect(res).toMatchObject({
      ok: true,
      openLots: [{ remainingQty: 3, costBasisPerShare: 120 }],
    });
  });

  it("still sells existing shares before same-day buys when they cover the sale", () => {
    const old = trade({ id: "old", quantity: 10, price: 50, tradeDate: "2025-03-03" });
    const buy = trade({ id: "buy", quantity: 10, price: 120, createdAtMs: 5 });
    const sell = trade({ id: "sell", action: "sell", quantity: 10, price: 100, createdAtMs: 9 });
    const res = replayLedgerTransactions({
      transactions: [deposit, old, buy, sell],
      splitsByTicker: noSplits,
    });
    expect(res.ok && res.realizedPnlByTxId.get("sell")).toBe(500);
    expect(res).toMatchObject({ openLots: [{ remainingQty: 10, costBasisPerShare: 120 }] });
  });

  it("counts pre-split shares at the post-split basis before deferring", () => {
    const old = trade({ id: "old", quantity: 5, tradeDate: "2025-03-03" });
    const buy = trade({ id: "buy", quantity: 1, price: 10, tradeDate: "2025-03-10" });
    const sell = trade({
      id: "sell",
      action: "sell",
      quantity: 20,
      price: 12,
      tradeDate: "2025-03-10",
    });
    const splitsByTicker = new Map([["NVDA", [{ exDate: "2025-03-07", ratio: 10 }]]]);
    const res = replayLedgerTransactions({
      transactions: [deposit, old, buy, sell],
      splitsByTicker,
      asOfDate: "2025-03-10",
    });
    expect(res.ok && res.realizedPnlByTxId.get("sell")).toBe(40);
  });

  it("still blocks a true short sale", () => {
    const sell = trade({ id: "sell", action: "sell", quantity: 11 });
    const res = replayLedgerTransactions({
      transactions: [deposit, trade({ id: "buy" }), sell],
      splitsByTicker: noSplits,
    });
    expect(res).toMatchObject({ ok: false, code: "SHORT_SELL_BLOCKED" });
  });

  it("closes the decision episode for an intraday round trip", () => {
    const transactions = [
      { ...deposit, thesisId: null },
      { ...trade({ id: "buy" }), thesisId: "th" },
      { ...trade({ id: "sell", action: "sell", price: 110 }), thesisId: "th" },
    ];
    const episodes = buildDecisionEpisodes({
      transactions,
      snapshotsByTxId: new Map(),
      splitsByTicker: noSplits,
      latestCloseByTicker: new Map(),
      asOfDate: "2025-03-05",
    });
    expect(episodes).toMatchObject([{ status: "closed", totalReturnPct: 10 }]);
  });
});

describe("splits whose prices have not been re-fetched", () => {
  const preSplitBars = [
    { barDate: "2025-03-04", close: 100 },
    { barDate: "2025-03-05", close: 102 },
  ];
  const market = {
    accountId: "acc",
    barsByTicker: new Map([["NVDA", preSplitBars]]),
    dividendsByTicker: new Map(),
    spyBars: [],
    spyDividends: [],
  };
  const transactions = [deposit, trade({ id: "buy" })];

  it("ignores splits not yet reflected in the stored bars", () => {
    const splits = new Map([
      [
        "NVDA",
        [
          { exDate: "2025-03-01", ratio: 2 },
          { exDate: "2025-03-06", ratio: 10 },
          { exDate: "2025-04-01", ratio: 3 },
        ],
      ],
      ["AAPL", [{ exDate: "2025-03-06", ratio: 4 }]],
    ]);
    expect(splitsReflectedInBars(market.barsByTicker, splits, "2025-03-10")).toEqual(
      new Map([
        ["NVDA", [{ exDate: "2025-03-01", ratio: 2 }]],
        ["AAPL", [{ exDate: "2025-03-06", ratio: 4 }]],
      ]),
    );
  });

  it("values NAV at the stale pre-split close instead of multiplying shares", () => {
    for (const exDate of ["2025-03-06", "2025-04-01"]) {
      const perf = buildPortfolioPerformanceSeries({
        ...market,
        transactions,
        splitsByTicker: new Map([["NVDA", [{ exDate, ratio: 10 }]]]),
        asOfDate: "2025-03-10",
      });
      expect(perf.totalNav).toBe(10_020);
    }
  });

  it("applies the split once a post-split bar arrives", () => {
    const perf = buildPortfolioPerformanceSeries({
      ...market,
      barsByTicker: new Map([
        [
          "NVDA",
          [
            { barDate: "2025-03-04", close: 10 },
            { barDate: "2025-03-06", close: 10.5 },
          ],
        ],
      ]),
      transactions,
      splitsByTicker: new Map([["NVDA", [{ exDate: "2025-03-06", ratio: 10 }]]]),
      asOfDate: "2025-03-10",
    });
    expect(perf.totalNav).toBe(10_050);
  });

  it("keeps risk weights on the same basis as the latest close", () => {
    const weights = computeLedgerPortfolioWeights({
      transactions,
      splitsByTicker: splitsReflectedInBars(
        market.barsByTicker,
        new Map([["NVDA", [{ exDate: "2025-03-06", ratio: 10 }]]]),
        "2025-03-10",
      ),
      latestCloseByTicker: new Map([["NVDA", 102]]),
      baseCurrency: "USD",
      fxRatesByCurrency: new Map(),
      asOfDate: "2025-03-10",
    });
    expect(weights.totalNav).toBe(10_020);
  });

  it("adopts the split once a post-split trade is booked but never marks it at the stale close", () => {
    const sale = trade({
      id: "sale",
      action: "sell",
      quantity: 50,
      price: 10.4,
      tradeDate: "2025-03-07",
    });
    const splitsByTicker = new Map([["NVDA", [{ exDate: "2025-03-06", ratio: 10 }]]]);
    const perf = buildPortfolioPerformanceSeries({
      ...market,
      transactions: [...transactions, sale],
      splitsByTicker,
      asOfDate: "2025-03-10",
    });
    expect(perf).toMatchObject({ basis: "rebase_pending", cashBalance: 9_520, totalNav: 10_020 });
    const applied = splitsReflectedInBars(market.barsByTicker, splitsByTicker, "2025-03-10", [
      sale,
    ]);
    expect(applied.get("NVDA")).toHaveLength(1);
    expect(staleCloseCutoffs(market.barsByTicker, applied)).toEqual(
      new Map([["NVDA", "2025-03-06"]]),
    );
    const weights = computeLedgerPortfolioWeights({
      transactions: [...transactions, sale],
      splitsByTicker: applied,
      latestCloseByTicker: new Map(),
      baseCurrency: "USD",
      fxRatesByCurrency: new Map(),
      asOfDate: "2025-03-10",
    });
    expect(weights).toMatchObject({ totalNav: 10_020, missingPriceTickers: ["NVDA"] });
  });
});
