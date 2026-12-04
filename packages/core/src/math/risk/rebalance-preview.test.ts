import { expect, it } from "vitest";
import { RebalanceLegInputSchema } from "../../contracts/analytics/rebalance-contracts";
import { computeRebalancePreview } from "./rebalance-preview";

const input: Parameters<typeof computeRebalancePreview>[0] = {
  basis: "ledger",
  baseCurrency: "USD",
  accountId: "acct",
  totalNav: 100,
  cashBalance: 30,
  cashWeightPct: 30,
  holdings: [{ ticker: "A", weightPct: 70, sectorTag: "Tech", tradeCurrency: "USD" }],
  trades: [
    { side: "trim", ticker: "A", amountBase: 30 },
    { side: "add", ticker: "B", deltaWeightPct: 30, tradeCurrency: "EUR" },
  ],
  navCoveragePct: 100,
  covariance: [
    [0.01, 0],
    [0, 0.04],
  ],
  covarianceTickers: ["A", "B"],
};
it("computes covered risk and omits it when a new name lacks history", () => {
  const result = computeRebalancePreview(input);
  expect(result.riskDelta).toMatchObject({
    status: "ready",
    beforeVolPct: 111.12,
    afterVolPct: 114.47,
  });
  expect(result.fxExposure.nonBaseAfterPct).toBe(30);
  expect(result.cashBuffer.afterAmount).toBe(30);
  expect(
    computeRebalancePreview({ ...input, covarianceTickers: ["A"], covariance: [[0.01]] }).riskDelta,
  ).toMatchObject({
    status: "omitted",
    navCoveragePct: 57.14,
    reason: "调仓后权益行情覆盖率不足 60%",
    rows: [],
    afterVolPct: null,
  });
  expect(
    computeRebalancePreview({ ...input, covarianceTickers: [], covariance: null }).riskDelta,
  ).toMatchObject({
    status: "omitted",
    navCoveragePct: 100,
    reason: "历史行情或跨币种汇率协方差不足",
    rows: [],
  });
});
it("blocks shorting and flags unfunded adds", () => {
  const result = computeRebalancePreview({
    ...input,
    trades: [
      { ticker: "B", side: "trim", amountBase: 1 },
      { ticker: "A", side: "add", amountBase: 31 },
    ],
  });
  expect(result).toMatchObject({
    shortSellBlocked: true,
    zeroLeverageOk: false,
    cashBuffer: { afterAmount: -1 },
  });
});

it("infers non-USD exchange currency before canonicalizing dot suffixes", () => {
  const eurLeg = RebalanceLegInputSchema.parse({
    ticker: "ASML.AS",
    side: "add",
    deltaWeightPct: 10,
  });
  expect(eurLeg).toMatchObject({ ticker: "ASML-AS", tradeCurrency: "EUR" });
  const gbpLeg = RebalanceLegInputSchema.parse({
    ticker: "BARC.L",
    side: "add",
    deltaWeightPct: 5,
  });
  expect(gbpLeg).toMatchObject({ ticker: "BARC-L", tradeCurrency: "GBP" });
});
