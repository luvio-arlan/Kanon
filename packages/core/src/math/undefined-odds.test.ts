import { describe, expect, it } from "vitest";
import type { MarketQuoteSnapshot } from "../contracts/market-contracts";
import { getStaticSampleDossier } from "../db/seeds/sample-dossiers";
import type { ThesisDetail } from "../schemas/research";
import { diagnoseThesis } from "./diagnosis/diagnose-thesis";
import {
  classifyMissingOdds,
  comparableOdds,
  isAttractiveOdds,
  isUntouchedScenarioSet,
} from "./display/display-format";
import { calculateHurdleLadder } from "./hurdle-ladder";
import { calculateImpliedExpectations, describeMissingMargin } from "./implied-expectations";
import { calculatePeerCompsTable } from "./institutional/peer-comps";
import { calculatePortfolioAnalytics } from "./portfolio-analytics";
import { suggestKellyCappedWeight } from "./sizing/kelly-capped-weight";
import { calculateValuationScenarios, repriceValuationSummary } from "./valuation-scenarios";

function thesisAt(params: {
  modelPrice: number;
  livePrice: number;
  targets: [number, number, number];
  ticker?: string;
}): ThesisDetail {
  const dossier = getStaticSampleDossier("nvda");
  if (!dossier) throw new Error("missing sample");
  const [bear, base, bull] = params.targets.map((eps) => ({ eps, peMultiple: 1 }));
  if (!bear || !base || !bull) throw new Error("missing targets");
  const input = { currentPrice: params.modelPrice, horizonYears: 3, bear, base, bull };
  return {
    ...dossier.thesis,
    ticker: params.ticker ?? "NVDA",
    currentPrice: params.livePrice,
    valuationInput: { ...dossier.thesis.valuationInput, ...input },
    valuation: repriceValuationSummary(calculateValuationScenarios(input), params.livePrice),
  };
}

const placeholder = () =>
  thesisAt({ modelPrice: 134.37, livePrice: 138.35, targets: [134.37, 134.37, 134.37] });
const belowBear = () =>
  thesisAt({ modelPrice: 900, livePrice: 735.23, targets: [829.59, 2587.5, 6045] });

describe("a placeholder scenario set stays unset after the price moves", () => {
  it("is not a price conflict", () => {
    const thesis = placeholder();
    expect(isUntouchedScenarioSet(thesis.valuation)).toBe(true);
    const ids = diagnoseThesis({ thesis, today: "2026-12-28" }).findings.map((f) => f.id);
    expect(ids).toContain("scenario-untouched");
    expect(ids).not.toContain("price-above_bull");
  });

  it("has no entry price or margin of safety to show", () => {
    const { valuation } = placeholder();
    const exp = calculateImpliedExpectations({ summary: valuation });
    expect(exp.marginOfSafetyPct).toBeNull();
    expect(exp.expectedMarginOfSafetyPct).toBeNull();
    expect(exp.hurdleEntry15).toBeNull();
    expect(exp.hurdleEntry20).toBeNull();
    expect(describeMissingMargin(valuation)).toBe("尚未设定三情景");
    expect(calculateHurdleLadder(valuation)).toBeNull();
    expect(describeMissingMargin(belowBear().valuation)).not.toBe("尚未设定三情景");
  });

  it("does not count as a valued position", () => {
    const thesis = { ...placeholder(), currentWeightPct: 10 };
    const analytics = calculatePortfolioAnalytics([thesis]);
    expect(analytics.valuedCount).toBe(0);
    expect(analytics.weightedBaseCagrPct).toBeNull();
    const row = calculatePeerCompsTable([thesis]).rows[0];
    expect(row?.baseTargetPrice).toBeNull();
    expect(row?.upsidePct).toBeNull();
    expect(row?.kellyMaxPct).toBeNull();
  });
});

describe("a price below the bear target leaves the downside undefined", () => {
  it("is neither a buy point nor attractive odds", () => {
    const { valuation } = belowBear();
    expect(classifyMissingOdds(valuation)).toBe("no_downside");
    const expectations = calculateImpliedExpectations({ summary: valuation });
    expect(valuation.currentPrice).toBeLessThan(expectations.hurdleEntry15 ?? 0);
    expect(expectations.isBelowHurdle15).toBe(false);
    expect(isAttractiveOdds(valuation)).toBe(false);
    expect(comparableOdds(valuation)).toBeUndefined();
    expect(calculateHurdleLadder(valuation)?.breakevenWinRatePct).toBeNull();
  });

  it("does not turn a missing downside into a maximum Kelly weight", () => {
    const kelly = suggestKellyCappedWeight(belowBear());
    expect(kelly.unsized).toBe(true);
    expect(kelly.maxPct).toBe(0);
    expect(kelly.rationale).toContain("下行未定义");
  });

  it("still sizes and flags a complete scenario set", () => {
    const thesis = thesisAt({ modelPrice: 100, livePrice: 100, targets: [80, 200, 260] });
    expect(calculateImpliedExpectations({ summary: thesis.valuation }).isBelowHurdle15).toBe(true);
    expect(isAttractiveOdds(thesis.valuation)).toBe(true);
    expect(suggestKellyCappedWeight(thesis).maxPct).toBeGreaterThan(0);
  });
});

describe("peer quotes follow the listing currency", () => {
  const quote = (currency: string): MarketQuoteSnapshot => ({
    ticker: "0700.HK",
    currency,
    sessionState: "REGULAR",
    regularPrice: 420,
    previousClose: 416,
    regularChange: 4,
    regularChangePct: 1,
    preMarketPrice: null,
    preMarketChange: null,
    preMarketChangePct: null,
    postMarketPrice: null,
    postMarketChange: null,
    postMarketChangePct: null,
    effectivePrice: 420,
    dayHigh: null,
    dayLow: null,
    fiftyTwoWeekHigh: 500,
    fiftyTwoWeekLow: 300,
    fiftyTwoWeekPositionPct: 60,
    volume: null,
    source: "yahoo",
    tier: "free",
    asOf: "2026-12-24T08:00:00.000Z",
    latencyMs: 10,
  });
  const listed = () =>
    thesisAt({ modelPrice: 400, livePrice: 400, targets: [320, 600, 700], ticker: "0700.HK" });

  it("uses a Hong Kong quote for a Hong Kong listing", () => {
    const row = calculatePeerCompsTable([listed()], { "0700.HK": quote("HKD") }).rows[0];
    expect(row?.livePrice).toBe(420);
    expect(row?.sessionState).toBe("REGULAR");
  });

  it("drops the price, session and 52-week high together when the currency differs", () => {
    const row = calculatePeerCompsTable([listed()], { "0700.HK": quote("USD") }).rows[0];
    expect(row?.livePrice).toBe(400);
    expect(row?.sessionState).toBeNull();
    expect(row?.drawdownFrom52wHighPct).toBeNull();
  });
});
