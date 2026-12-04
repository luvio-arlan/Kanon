import { afterAll, beforeAll, expect, it } from "vitest";
import { DEFAULT_WORKSPACE_USER_ID as userId } from "../../../contracts/auth-contracts";
import {
  buildAlignedDailyReturns,
  computeRebalancePreview,
  convertAlignedReturnsToBase,
  estimateShrunkCovariance,
} from "../../../math/risk";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { withTenantContext } from "../security/tenant-context";
import { upsertPriceBars } from "../warehouse/price-bars-store";
import { upsertFxRates, upsertSecurity } from "../warehouse/securities-and-fx-store";
import {
  createPortfolioAccount,
  recordPortfolioTransaction,
} from "../workflows/portfolio-ledger-store";
import {
  loadPortfolioAnalyticsContext,
  loadRebalanceMarketAndFxSupplement,
} from "./analytics-context-store";

let db: KanonDb;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createMemoryKanonDb({ enforceRls: true }));
});
afterAll(() => close());

it("loads missing trade-currency FX and -10d lookback bars for cross-currency rebalance", async () => {
  const startMs = Date.UTC(2025, 0, 1);
  const dates = Array.from({ length: 70 }, (_, i) =>
    new Date(startMs + i * 86_400_000).toISOString().slice(0, 10),
  );
  const fromDate = dates[5] ?? "2025-01-06";
  await withTenantContext(db, userId, async (tx) => {
    const nvda = await upsertSecurity(tx, { ticker: "NVDA", name: "NVIDIA", currency: "USD" });
    const tencent = await upsertSecurity(tx, {
      ticker: "0700-HK",
      name: "Tencent",
      currency: "HKD",
    });
    const bar = (securityId: string, barDate: string, close: number) => ({
      securityId,
      barDate,
      open: close,
      high: close,
      low: close,
      close,
      adjClose: close,
      source: "test",
    });
    await upsertPriceBars(tx, [
      ...dates.map((barDate, i) => bar(nvda.id, barDate, 100 + (i % 5) * 2)),
      ...dates.map((barDate, i) => bar(tencent.id, barDate, 400 + (i % 7) * 5)),
    ]);
    await upsertFxRates(
      tx,
      dates.map((rateDate, i) => ({
        currency: "HKD",
        rateDate,
        usdPerUnit: 0.128 + (i % 3) * 0.0005,
        source: "ecb",
      })),
    );
    const account = await createPortfolioAccount(tx, { userId, name: "USD Rebalance" });
    await recordPortfolioTransaction(tx, {
      userId,
      accountId: account.id,
      ticker: "CASH",
      action: "deposit",
      quantity: 10_000,
      price: 1,
      tradeDate: dates[10] ?? "2025-01-11",
      noLeverageConfirmed: true,
    });
    await recordPortfolioTransaction(tx, {
      userId,
      accountId: account.id,
      ticker: "NVDA",
      action: "buy",
      quantity: 70,
      price: 100,
      tradeDate: dates[10] ?? "2025-01-11",
      noLeverageConfirmed: true,
    });

    const ctx = await loadPortfolioAnalyticsContext(tx, {
      userId,
      accountId: account.id,
      minHistoryFromDate: fromDate,
    });
    if (ctx.kind !== "ready") throw new Error(ctx.kind);
    expect(ctx.currencies).toEqual(["USD"]);
    expect(ctx.fxRatesByCurrency.has("HKD")).toBe(false);

    const supplemented = await loadRebalanceMarketAndFxSupplement(tx, {
      ctx,
      tickers: ["NVDA", "0700-HK"],
      currencies: ["USD", "HKD"],
      fromDate,
    });
    expect(supplemented.barsByTicker.get("0700-HK")?.[0]?.barDate).toBe(dates[0]);
    expect(supplemented.fxRatesByCurrency.get("HKD")?.[0]?.rateDate).toBe(dates[0]);

    const aligned = buildAlignedDailyReturns({
      tickers: ["NVDA", "0700-HK"],
      barsByTicker: supplemented.barsByTicker,
      dividendsByTicker: supplemented.dividendsByTicker,
    });
    const baseReturns = convertAlignedReturnsToBase({
      holdings: [
        { ticker: "NVDA", tradeCurrency: "USD" },
        { ticker: "0700-HK", tradeCurrency: "HKD" },
      ],
      baseCurrency: "USD",
      barsByTicker: supplemented.barsByTicker,
      fxRatesByCurrency: supplemented.fxRatesByCurrency,
      dates: aligned.dates,
      returnSeries: aligned.returnSeries,
    });
    expect(baseReturns).not.toBeNull();
    const cov = baseReturns ? estimateShrunkCovariance(baseReturns) : null;
    expect(cov?.covariance).toHaveLength(2);
    const preview = computeRebalancePreview({
      basis: "ledger",
      accountId: account.id,
      baseCurrency: "USD",
      totalNav: 10_000,
      cashBalance: 3_000,
      cashWeightPct: 30,
      holdings: [{ ticker: "NVDA", weightPct: 70, sectorTag: "Semis", tradeCurrency: "USD" }],
      trades: [
        { ticker: "NVDA", side: "trim", deltaWeightPct: 20 },
        { ticker: "0700-HK", side: "add", deltaWeightPct: 20, tradeCurrency: "HKD" },
      ],
      navCoveragePct: 100,
      covariance: cov?.covariance ?? null,
      covarianceTickers: aligned.includedTickers,
    });
    expect(preview.riskDelta.status).toBe("ready");
    expect(preview.riskDelta.rows.map((r) => r.ticker)).toEqual(["NVDA", "0700-HK"]);
  });
});
