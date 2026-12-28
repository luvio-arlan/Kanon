import { resolveThesisCurrency } from "../../contracts/intel/primitives";
import type { MarketQuoteSnapshot, MarketSessionState } from "../../contracts/market-contracts";
import type { ThesisDetail } from "../../schemas/research";
import {
  classifyMissingOdds,
  isUntouchedScenarioSet,
  type MissingOddsKind,
} from "../display/display-format";
import { calculateImpliedExpectations } from "../implied-expectations";
import { calculateResearchReadiness } from "../research-readiness";
import { suggestKellyCappedWeight } from "../sizing/kelly-capped-weight";
import {
  calculateValuationScenarios,
  hasInvalidValuationInput,
  roundTo,
  sanitizeValuationInput,
} from "../valuation-scenarios";

export interface PeerCompRow {
  thesisId: string;
  ticker: string;
  companyName: string;
  sectorTag: string;
  anchorPrice: number;
  livePrice: number;
  sessionState: MarketSessionState | null;
  dayChangePct: number | null;
  drawdownFrom52wHighPct: number | null;
  baseTargetPrice: number | null;
  upsidePct: number | null;
  baseCagrPct: number | null;
  marginOfSafetyPct: number | null;
  riskRewardRatio: number | null;
  missingOdds: MissingOddsKind | null;
  basePeMultiple: number | null;
  hurdleEntry15: number | null;
  belowHurdle15: boolean;
  readinessScore: number;
  currentWeightPct: number;
  kellyMaxPct: number | null;
  weightGapPct: number | null;
  upcomingCatalysts: number;
  warningCount: number;
  valuationIncomplete?: boolean;
}

export interface PeerCompsMedians {
  upsidePct: number | null;
  baseCagrPct: number | null;
  marginOfSafetyPct: number | null;
  riskRewardRatio: number | null;
  readinessScore: number | null;
}

export interface PeerCompsTable {
  rows: PeerCompRow[];
  medians: PeerCompsMedians;
}

function medianOf(values: readonly (number | null)[], decimals = 1): number | null {
  const sorted = values
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  const a = sorted[mid] ?? 0;
  if (sorted.length % 2 === 1) return roundTo(a, decimals);
  const b = sorted[mid - 1] ?? a;
  return roundTo((a + b) / 2, decimals);
}

function resolveUsableQuote(ticker: string, quote: MarketQuoteSnapshot | undefined) {
  if (!quote?.effectivePrice || quote.effectivePrice <= 0) return undefined;
  const expected = resolveThesisCurrency({ ticker });
  return !quote.currency || quote.currency.toUpperCase() === expected ? quote : undefined;
}

const UNVALUED_FIELDS = {
  valuationIncomplete: true as const,
  baseTargetPrice: null,
  upsidePct: null,
  baseCagrPct: null,
  marginOfSafetyPct: null,
  riskRewardRatio: null,
  missingOdds: "untouched" as const,
  basePeMultiple: null,
  hurdleEntry15: null,
  belowHurdle15: false,
  kellyMaxPct: null,
};

function computePeerValuationFields(thesis: ThesisDetail, livePrice: number) {
  const checked = sanitizeValuationInput({ ...thesis.valuationInput, currentPrice: livePrice });
  if (hasInvalidValuationInput(thesis) || !checked.ok || isUntouchedScenarioSet(thesis.valuation)) {
    return UNVALUED_FIELDS;
  }
  const activeVal =
    Math.abs(livePrice - thesis.currentPrice) > 0.001
      ? {
          ...calculateValuationScenarios(checked.input),
          modelPrice: thesis.valuation.modelPrice ?? thesis.currentPrice,
        }
      : thesis.valuation;
  const exp = calculateImpliedExpectations({ summary: activeVal });
  const kelly = suggestKellyCappedWeight({
    ...thesis,
    currentPrice: livePrice,
    valuation: activeVal,
  });
  return {
    baseTargetPrice: activeVal.base.targetPrice,
    upsidePct: activeVal.upsidePct,
    baseCagrPct: activeVal.base.cagrPct,
    marginOfSafetyPct: exp.marginOfSafetyPct,
    riskRewardRatio: activeVal.riskRewardRatio,
    missingOdds: classifyMissingOdds(activeVal),
    basePeMultiple: activeVal.base.peMultiple,
    hurdleEntry15: exp.hurdleEntry15,
    belowHurdle15: exp.isBelowHurdle15,
    kellyMaxPct: kelly.unsized ? null : kelly.maxPct,
  };
}

function buildPeerRow(
  thesis: ThesisDetail,
  rawQuote: MarketQuoteSnapshot | undefined,
): PeerCompRow {
  const quote = resolveUsableQuote(thesis.ticker, rawQuote);
  const livePrice = quote?.effectivePrice ?? thesis.currentPrice;
  const valFields = computePeerValuationFields(thesis, livePrice);
  const readiness = calculateResearchReadiness(thesis);
  const drawdownFrom52wHighPct =
    quote?.fiftyTwoWeekHigh && quote.fiftyTwoWeekHigh > 0
      ? roundTo(((livePrice - quote.fiftyTwoWeekHigh) / quote.fiftyTwoWeekHigh) * 100, 1)
      : null;

  return {
    thesisId: thesis.id,
    ticker: thesis.ticker,
    companyName: thesis.companyName,
    sectorTag: thesis.sectorTag,
    anchorPrice: thesis.currentPrice,
    livePrice,
    sessionState: quote?.sessionState ?? null,
    dayChangePct: quote?.regularChangePct ?? null,
    drawdownFrom52wHighPct,
    readinessScore: readiness.scorePct,
    currentWeightPct: thesis.currentWeightPct,
    weightGapPct:
      valFields.kellyMaxPct === null
        ? null
        : roundTo(valFields.kellyMaxPct - thesis.currentWeightPct, 1),
    upcomingCatalysts: thesis.catalysts.filter((c) => c.status === "upcoming").length,
    warningCount: thesis.hypotheses.filter((h) => h.status === "warning").length,
    ...valFields,
  };
}

export function calculatePeerCompsTable(
  theses: readonly ThesisDetail[],
  liveQuotes?: Readonly<Record<string, MarketQuoteSnapshot>>,
): PeerCompsTable {
  const active = theses.filter((t) => t.status === "active");
  const normalizedQuotes = liveQuotes
    ? new Map(Object.entries(liveQuotes).map(([k, v]) => [k.trim().toUpperCase(), v]))
    : null;
  const rows = active.map((thesis) =>
    buildPeerRow(thesis, normalizedQuotes?.get(thesis.ticker.trim().toUpperCase())),
  );
  const completeRows = rows.filter((r) => !r.valuationIncomplete);
  const definedOdds = completeRows.filter((r) => r.missingOdds === null);

  return {
    rows,
    medians: {
      upsidePct: medianOf(completeRows.map((r) => r.upsidePct)),
      baseCagrPct: medianOf(completeRows.map((r) => r.baseCagrPct)),
      marginOfSafetyPct: medianOf(completeRows.map((r) => r.marginOfSafetyPct)),
      riskRewardRatio:
        definedOdds.length * 2 > completeRows.length
          ? medianOf(
              definedOdds.map((r) => r.riskRewardRatio),
              2,
            )
          : null,
      readinessScore: medianOf(rows.map((r) => r.readinessScore)),
    },
  };
}
