import { describe, expect, it } from "vitest";
import {
  buildPortfolioPerformanceSeries,
  buildTotalReturnIndex,
  computeDailyTwr,
  computeMaxDrawdown,
  type ReplayTxInput,
  replayLedgerTransactions,
} from "./index";

describe("S0 Deterministic Ledger Replay & Zero-Leverage Path Validation", () => {
  it("blocks backdated buys that make historical cash negative (CASH_PATH_NEGATIVE) vs tail overdraft (INSUFFICIENT_CASH)", () => {
    const baseDeposit: ReplayTxInput = {
      id: "tx-dep",
      ticker: "CASH",
      action: "deposit",
      quantity: 10_000,
      price: 1,
      fees: 0,
      tradeDate: "2025-03-01",
      createdAtMs: 1,
    };
    const backdatedBuy: ReplayTxInput = {
      id: "tx-back",
      ticker: "NVDA",
      action: "buy",
      quantity: 10,
      price: 100,
      fees: 0,
      tradeDate: "2025-02-01",
      createdAtMs: 2,
    };
    const backRes = replayLedgerTransactions({
      transactions: [baseDeposit, backdatedBuy],
      splitsByTicker: new Map(),
    });
    expect(backRes.ok).toBe(false);
    if (!backRes.ok) {
      expect(backRes.code).toBe("CASH_PATH_NEGATIVE");
      expect(backRes.failDate).toBe("2025-02-01");
    }

    const tailOverBuy: ReplayTxInput = {
      ...backdatedBuy,
      id: "tx-tail",
      quantity: 200,
      tradeDate: "2025-03-02",
    };
    const tailRes = replayLedgerTransactions({
      transactions: [baseDeposit, tailOverBuy],
      splitsByTicker: new Map(),
    });
    expect(tailRes.ok).toBe(false);
    if (!tailRes.ok) expect(tailRes.code).toBe("INSUFFICIENT_CASH");
  });

  it("handles 10:1 stock split for FIFO lot sizing, post-split selling, and realized PnL", () => {
    const txs: ReplayTxInput[] = [
      {
        id: "d1",
        ticker: "CASH",
        action: "deposit",
        quantity: 10_000,
        price: 1,
        fees: 0,
        tradeDate: "2024-01-02",
        createdAtMs: 1,
      },
      {
        id: "b1",
        ticker: "NVDA",
        action: "buy",
        quantity: 5,
        price: 1000,
        fees: 0,
        tradeDate: "2024-01-03",
        createdAtMs: 2,
      },
      {
        id: "s1",
        ticker: "NVDA",
        action: "sell",
        quantity: 30,
        price: 120,
        fees: 0,
        tradeDate: "2024-06-20",
        createdAtMs: 3,
      },
    ];
    const res = replayLedgerTransactions({
      transactions: txs,
      splitsByTicker: new Map([["NVDA", [{ exDate: "2024-06-10", ratio: 10 }]]]),
      asOfDate: "2024-07-01",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.realizedPnlByTxId.get("s1")).toBe(600);
    expect(res.openLots).toHaveLength(1);
    expect(res.openLots[0]?.remainingQty).toBe(20);
    expect(res.openLots[0]?.costBasisPerShare).toBe(100);
    expect(res.cashBalance).toBe(8600);
  });

  it("recalculates subsequent sell realized_pnl when a cheaper backdated buy is inserted", () => {
    const txs: ReplayTxInput[] = [
      {
        id: "d1",
        ticker: "CASH",
        action: "deposit",
        quantity: 10_000,
        price: 1,
        fees: 0,
        tradeDate: "2025-01-01",
        createdAtMs: 1,
      },
      {
        id: "b-early",
        ticker: "MSFT",
        action: "buy",
        quantity: 10,
        price: 100,
        fees: 0,
        tradeDate: "2025-01-05",
        createdAtMs: 4,
      },
      {
        id: "b-late",
        ticker: "MSFT",
        action: "buy",
        quantity: 10,
        price: 150,
        fees: 0,
        tradeDate: "2025-01-10",
        createdAtMs: 2,
      },
      {
        id: "s1",
        ticker: "MSFT",
        action: "sell",
        quantity: 10,
        price: 160,
        fees: 0,
        tradeDate: "2025-02-01",
        createdAtMs: 3,
      },
    ];
    const res = replayLedgerTransactions({ transactions: txs, splitsByTicker: new Map() });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.realizedPnlByTxId.get("s1")).toBe(600);
  });
});

describe("S1 Real NAV, TWR, Modified Dietz, Drawdown & SPY Total Return", () => {
  it("keeps TWR and Max Drawdown invariant to mid-period deposits and withdrawals", () => {
    const noFlow = computeDailyTwr([
      { date: "2025-01-01", nav: 10_000, netFlow: 0 },
      { date: "2025-01-02", nav: 11_000, netFlow: 0 },
      { date: "2025-01-03", nav: 9_900, netFlow: 0 },
    ]);
    const withLargeDeposit = computeDailyTwr([
      { date: "2025-01-01", nav: 10_000, netFlow: 0 },
      { date: "2025-01-02", nav: 61_000, netFlow: 50_000 },
    ]);
    expect(withLargeDeposit.annualizedTwrPct).toBeNull();
    expect(noFlow.twrPct).toBeCloseTo(-1, 2);

    const flatWithWithdrawal = computeDailyTwr([
      { date: "2025-01-01", nav: 10_000, netFlow: 0 },
      { date: "2025-01-02", nav: 12_000, netFlow: 0 },
      { date: "2025-01-03", nav: 6_000, netFlow: -6_000 },
    ]);
    const dd = computeMaxDrawdown(
      flatWithWithdrawal.cumSeries.map((twrCumPct, i) => ({
        date: `2025-01-0${i + 1}`,
        twrCumPct,
      })),
    );
    expect(flatWithWithdrawal.twrPct).toBeCloseTo(20, 2);
    expect(dd.maxDrawdownPct).toBe(0);
  });

  it("computes SPY total return strictly from close + dividends and flags unrecorded holding dividends", () => {
    const spyBars = [
      { barDate: "2025-01-02", close: 500 },
      { barDate: "2025-01-03", close: 500 },
      { barDate: "2025-01-04", close: 505 },
    ];
    const spyTrNoDiv = buildTotalReturnIndex(spyBars, []);
    const spyTrWithDiv = buildTotalReturnIndex(spyBars, [{ exDate: "2025-01-03", amount: 5 }]);
    expect(spyTrWithDiv.get("2025-01-04") ?? 0).toBeGreaterThan(spyTrNoDiv.get("2025-01-04") ?? 0);

    const perf = buildPortfolioPerformanceSeries({
      accountId: "acct-1",
      transactions: [
        {
          id: "d1",
          ticker: "CASH",
          action: "deposit",
          quantity: 10_000,
          price: 1,
          fees: 0,
          tradeDate: "2025-01-02",
          createdAtMs: 1,
        },
        {
          id: "b1",
          ticker: "AAPL",
          action: "buy",
          quantity: 50,
          price: 200,
          fees: 0,
          tradeDate: "2025-01-02",
          createdAtMs: 2,
        },
      ],
      barsByTicker: new Map([
        [
          "AAPL",
          [
            { barDate: "2025-01-02", close: 200 },
            { barDate: "2025-01-03", close: 204 },
            { barDate: "2025-01-04", close: 210 },
          ],
        ],
      ]),
      splitsByTicker: new Map(),
      dividendsByTicker: new Map([["AAPL", [{ exDate: "2025-01-03", amount: 0.25 }]]]),
      spyBars,
      spyDividends: [{ exDate: "2025-01-03", amount: 5 }],
      asOfDate: "2025-01-04",
    });
    expect(perf.status).toBe("ready");
    expect(perf.totalNav).toBe(10_500);
    expect(perf.twrPct).toBeCloseTo(5, 1);
    expect(perf.spyTrPct).toBeGreaterThan(1.5);
    expect(perf.unrecordedDividends).toHaveLength(1);
    expect(perf.unrecordedDividends[0]?.estimatedTotal).toBe(12.5);
  });
});

describe("Ledger and NAV consistency", () => {
  const buy: ReplayTxInput = {
    id: "buy",
    ticker: "ABC",
    action: "buy",
    quantity: 1,
    price: 100,
    fees: 0,
    tradeDate: "2025-01-02",
    createdAtMs: 2,
  };
  const opening: ReplayTxInput = {
    ...buy,
    ticker: "CASH",
    action: "deposit",
    id: "opening",
    isOpeningBalance: true,
    tradeDate: "2025-01-06",
    createdAtMs: 1,
  };
  const market = {
    accountId: "acct",
    barsByTicker: new Map([
      [
        "ABC",
        [
          { barDate: "2025-01-02", close: 100 },
          { barDate: "2025-01-03", close: 120 },
        ],
      ],
    ]),
    asOfDate: "2025-01-06",
    splitsByTicker: new Map(),
    dividendsByTicker: new Map(),
    spyBars: [],
    spyDividends: [],
  };

  it("applies opening cash before backfilled trades without dropping historical NAV", () => {
    const perf = buildPortfolioPerformanceSeries({ ...market, transactions: [opening, buy] });
    expect(perf.series[0]).toMatchObject({ date: buy.tradeDate, netFlow: 100, cash: 0 });
    expect(perf.totalNav).toBe(120);
    expect(perf.twrPct).toBe(20);
    expect(opening.tradeDate).toBe("2025-01-06");
  });

  it("does not create NAV from reversed or future trades on a quoted date", () => {
    const reversed = { ...opening, id: "cancel", reversesTxId: opening.id };
    for (const transactions of [[opening, reversed], [opening]]) {
      expect(
        buildPortfolioPerformanceSeries({ ...market, asOfDate: "2025-01-03", transactions }),
      ).toMatchObject({ status: "empty", series: [] });
    }
  });

  it("never credits sales of unowned fractional shares", () => {
    const sale: ReplayTxInput = { ...buy, action: "sell", quantity: 1e-6, price: 1e9 };
    expect(replayLedgerTransactions({ ...market, transactions: [sale] })).toMatchObject({
      ok: false,
      code: "SHORT_SELL_BLOCKED",
    });
  });

  it("preserves tiny owned lots and their sale cost", () => {
    const tiny = { ...buy, quantity: 1e-8, price: 1e9 };
    const held = replayLedgerTransactions({ ...market, transactions: [opening, tiny] });
    expect(held).toMatchObject({ openLots: [{ remainingQty: 1e-8 }] });
    const sold = replayLedgerTransactions({
      ...market,
      transactions: [
        opening,
        tiny,
        {
          ...tiny,
          id: "sale",
          action: "sell",
          price: 9e8,
          tradeDate: "2025-01-03",
        },
      ],
    });
    expect(sold.ok && sold.realizedPnlByTxId.get("sale")).toBe(-1);
  });

  it("fully liquidates many fractional lots despite float summation drift", () => {
    const drip = (count: number, quantity: number) =>
      Array.from({ length: count }, (_, i) => ({ ...buy, id: `drip${i}`, quantity, price: 1 }));
    for (const [count, quantity, sold] of [
      [88, 0.1, 8.8],
      [365, 0.0137, 5.0005],
    ] as const) {
      const sale = { ...buy, id: "close", action: "sell" as const, quantity: sold, price: 2 };
      const transactions = [
        opening,
        ...drip(count, quantity),
        { ...sale, tradeDate: "2025-01-03" },
      ];
      expect(replayLedgerTransactions({ ...market, transactions })).toMatchObject({
        ok: true,
        openLots: [],
      });
    }
  });

  it("carries fractional cash across days instead of rounding it away daily", () => {
    const transactions: ReplayTxInput[] = [
      opening,
      ...["02", "03", "04"].map((day) => ({
        ...buy,
        action: "dividend" as const,
        id: day,
        price: 0.004,
        tradeDate: `2025-01-${day}`,
      })),
    ];
    const perf = buildPortfolioPerformanceSeries({ ...market, transactions });
    expect(perf.cashBalance).toBe(100.01);
    expect(replayLedgerTransactions({ ...market, transactions })).toMatchObject({
      cashBalance: perf.cashBalance,
    });
  });

  it("reports complete losses without treating withdrawals as losses", () => {
    const start = { date: "2025-01-01", nav: 100, netFlow: 0 };
    const end = { date: "2025-01-02", nav: 0, netFlow: 0 };
    expect(computeDailyTwr([start, end]).twrPct).toBe(-100);
    expect(computeDailyTwr([start, { ...end, netFlow: -100 }]).twrPct).toBe(0);
  });

  it("captures Day-0 intraday return consistently across TWR and Modified Dietz and annualizes by calendar days", () => {
    const dayZeroMove = computeDailyTwr([
      { date: "2025-01-02", nav: 105, netFlow: 100 },
      { date: "2025-01-03", nav: 120, netFlow: 0 },
    ]);
    expect(dayZeroMove.twrPct).toBe(20);
    expect(dayZeroMove.modifiedDietzPct).toBe(20);
    expect(dayZeroMove.cumSeries).toEqual([5, 20]);

    const multiMarketYear = Array.from({ length: 286 }, (_, i) => {
      const dt = new Date(Date.UTC(2024, 0, 1) + Math.round((i * 365) / 285) * 86_400_000)
        .toISOString()
        .slice(0, 10);
      return {
        date: dt,
        nav: 100 * 1.2 ** (i / 285),
        netFlow: i === 0 ? 100 : 0,
      };
    });
    const ann = computeDailyTwr(multiMarketYear);
    expect(ann.twrPct).toBeCloseTo(20, 1);
    expect(ann.annualizedTwrPct).toBeCloseTo(20, 0);
  });
});
