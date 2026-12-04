import { describe, expect, it, vi } from "vitest";
import { PortfolioRiskResponseSchema } from "../../contracts/analytics";
import * as covarianceModule from "./covariance";
import { computeMultiCurrencyRiskSplit } from "./fx-risk-split";

const bars = Array.from({ length: 61 }, (_, i) => ({
  barDate: new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
  close: 100,
}));
const input = {
  holdings: [
    { ticker: "A", weightPct: 50, tradeCurrency: "USD" },
    { ticker: "B", weightPct: 50, tradeCurrency: "EUR" },
  ] as const,
  cashWeightPct: 0,
  baseCurrency: "USD" as const,
  barsByTicker: new Map([
    ["A", bars],
    ["B", bars],
  ]),
  dividendsByTicker: new Map(),
  spyBars: bars,
  spyDividends: [],
  fxRatesByCurrency: new Map([
    ["EUR", bars.map((b, i) => ({ rateDate: b.barDate, usdPerUnit: i % 2 ? 1.05 : 1 }))],
  ]),
};

describe("multi-currency risk", () => {
  it("attributes volatility on flat securities to FX only", () => {
    const risk = PortfolioRiskResponseSchema.parse(computeMultiCurrencyRiskSplit(input));
    expect(risk.localSecurityRisk.annualizedVolPct).toBe(0);
    const expected = ((0.05 - (1 / 1.05 - 1)) / 2) * 0.5 * Math.sqrt(252) * 100;
    expect(risk.baseCurrencyRisk.annualizedVolPct).toBeCloseTo(expected, 2);
    expect(risk.annualizedVolPct).toBe(risk.baseCurrencyRisk.annualizedVolPct);
  });

  it("retains local risk if the first FX observation misses the opening bar", () => {
    const rates = input.fxRatesByCurrency.get("EUR")?.slice(1) ?? [];
    const risk = computeMultiCurrencyRiskSplit({
      ...input,
      fxRatesByCurrency: new Map([["EUR", rates]]),
    });
    expect(risk.localSecurityRisk.status).toBe("ready");
    expect(risk.baseCurrencyRisk).toMatchObject({
      status: "unavailable",
      missingFxCurrencies: ["EUR"],
      annualizedVolPct: null,
    });
    expect(risk.annualizedVolPct).toBe(0);
  });

  it("keeps base volatility available when only the benchmark lacks FX", () => {
    const portfolio = {
      ...input,
      holdings: [input.holdings[1]],
      baseCurrency: "EUR" as const,
      spyBars: bars.map((b, i) => ({ ...b, close: i % 2 ? 105 : 100 })),
    };
    const risk = computeMultiCurrencyRiskSplit({ ...portfolio, fxRatesByCurrency: new Map() });
    expect(risk.localSecurityRisk.portfolioBeta).toBe(0);
    expect(risk.baseCurrencyRisk).toMatchObject({
      status: "ready",
      annualizedVolPct: 0,
      portfolioBeta: null,
    });
    // The benchmark's USD moves exactly offset USD -> EUR exchange-rate moves.
    expect(computeMultiCurrencyRiskSplit(portfolio).baseCurrencyRisk.portfolioBeta).toBeNull();
  });

  it.each([50, 60, 70])("gates covariance on covered equity weight: %i%%", (covered) => {
    const holdings = [
      { ...input.holdings[0], weightPct: covered / 2 },
      { ...input.holdings[1], weightPct: (100 - covered) / 2 },
    ];
    const risk = computeMultiCurrencyRiskSplit({
      ...input,
      holdings,
      cashWeightPct: 50,
      barsByTicker: new Map([["A", bars]]),
    });
    expect(risk.navCoveragePct).toBe(covered);
    if (covered >= 60) {
      expect(risk).toMatchObject({ status: "ready", baseCurrencyRisk: { status: "ready" } });
      return;
    }
    expect(risk).toMatchObject({
      status: "insufficient_coverage",
      basis: "insufficient_history",
      annualizedVolPct: null,
    });
    for (const block of [risk.localSecurityRisk, risk.baseCurrencyRisk]) {
      expect(block).toMatchObject({
        status: "unavailable",
        unavailableReason: expect.stringContaining("50%"),
      });
      expect(block.contributions.every((r) => r.mcrPct === null && r.pcrPct === null)).toBe(true);
    }
  });

  it("never reports ready status when covariance estimation returns null", () => {
    const spy = vi.spyOn(covarianceModule, "estimateShrunkCovariance").mockReturnValue(null);
    try {
      const risk = PortfolioRiskResponseSchema.parse(computeMultiCurrencyRiskSplit(input));
      expect(risk.status).toBe("insufficient_history");
      expect(risk.basis).toBe("insufficient_history");
      expect(risk.localSecurityRisk.status).toBe("unavailable");
      expect(risk.baseCurrencyRisk.status).toBe("unavailable");
      expect(risk.annualizedVolPct).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
