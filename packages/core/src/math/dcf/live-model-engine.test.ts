import { expect, it } from "vitest";
import { LiveModelDriverInputsSchema } from "../../contracts/model/model-contracts";
import {
  computeLiveModel,
  deriveDefaultLiveDrivers,
  isFinancialOrReitSector,
} from "./live-model-engine";

const annual = {
  fiscalYear: "2025",
  revenue: 12e9,
  operatingIncome: 3.6e9,
  cashAndEquiv: 0,
  totalDebt: 0,
  dilutedShares: 270e6,
  grossProfit: null,
  grossMarginPct: null,
  netIncome: null,
  operatingCashFlow: null,
  capex: null,
  freeCashFlow: null,
  dilutedEps: null,
};
const input = {
  annuals: [annual],
  currentPrice: 70,
  sectorTag: "Technology",
  drivers: { initialRevenueGrowthPct: 12, initialEbitMarginPct: 30, waccPct: 9 },
};
it("checks template applicability before SEC and driver validation", () => {
  for (const sectorTag of [
    "银行",
    "保险",
    "寿险",
    "财险",
    "投行",
    "金融",
    "券商",
    "地产信托",
    "Financials",
    "Banks",
    "Banking",
    "Bancorp",
    "Mortgage REITs",
    "Real Estate Investment Trust",
    "Consumer Finance",
    "asset management",
    "Capital Markets",
    "credit services",
  ]) {
    expect(computeLiveModel({ ...input, annuals: [], sectorTag }).status).toBe(
      "template_inapplicable",
    );
  }
  for (const allowedTag of [
    "Riverbank Software",
    "金融科技",
    "FinTech",
    "Financial Technology",
    "证券软件",
    "银行IT",
    "保险科技",
  ]) {
    expect(isFinancialOrReitSector(allowedTag)).toBe(false);
  }
  expect(computeLiveModel({ ...input, annuals: [] }).status).toBe("missing_base");
});
it("distinguishes zero balances from missing inputs", () => {
  for (const key of ["cashAndEquiv", "totalDebt"])
    expect(computeLiveModel({ ...input, annuals: [{ ...annual, [key]: null }] }).status).toBe(
      "missing_balance_sheet",
    );
  expect(computeLiveModel(input).status).toBe("ready");
});
it("resolves scenarios from one confirmed base with price and assumption provenance", () => {
  const drivers = deriveDefaultLiveDrivers({ ...input, priceAsOf: "2026-01-31" });
  expect(drivers.initialEbitMarginPct).toBe(30);
  expect(drivers.waccPct).toBe(9.5);
  expect(deriveDefaultLiveDrivers({ ...input, annuals: [] }).waccPct).toBe(9);
  const args = {
    ...input,
    drivers: {
      ...drivers,
      initialRevenueGrowthPct: 15,
      assumptionMeta: { waccPct: { owner: " IC ", note: "Debt confirmed" } },
    },
  };
  const m = computeLiveModel(args);
  if (m.status !== "ready") throw new Error(m.reason);
  expect(m).toEqual(computeLiveModel(args));
  expect(m).toMatchObject({
    formulaVersion: "live-model/1",
    priceAsOf: "2026-01-31",
    drivers: { assumptionMeta: { waccPct: { owner: "IC", note: "Debt confirmed" } } },
  });
  const { base, bear, bull } = m.scenarios;
  expect(m.baseDcf).toBe(base.dcf);
  expect(base.drivers.initialRevenueGrowthPct).toBe(15);
  expect(bear.fairValuePerShare).toBeLessThan(base.fairValuePerShare);
  expect(bull.fairValuePerShare).toBeGreaterThan(base.fairValuePerShare);
  expect(m.weightedTargetPrice).toBeCloseTo(
    (bear.fairValuePerShare + 2 * base.fairValuePerShare + bull.fairValuePerShare) / 4,
    2,
  );
});
it("rejects invalid terminal spreads, risk-free ceilings and scenario weights", () => {
  const d = deriveDefaultLiveDrivers(input);
  if (!d.scenarios) throw new Error("Missing scenarios");
  for (const patch of [
    { waccPct: 3.5 },
    { riskFreeRatePct: 2 },
    { scenarios: { ...d.scenarios, bear: { ...d.scenarios.bear, probability: 0.5 } } },
    { scenarios: { ...d.scenarios, bull: { ...d.scenarios.bull, waccPct: 3 } } },
    {
      riskFreeRatePct: 3.5,
      scenarios: { ...d.scenarios, bull: { ...d.scenarios.bull, terminalGrowthPct: 4 } },
    },
  ])
    expect(computeLiveModel({ ...input, drivers: { ...d, ...patch } }).status).toBe(
      "invalid_inputs",
    );
  expect(computeLiveModel({ ...input, currentPrice: NaN }).status).toBe("invalid_inputs");
  expect(LiveModelDriverInputsSchema.parse(input.drivers).priceAsOf).toBe("unavailable");
});
