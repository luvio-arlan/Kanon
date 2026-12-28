import { calculateImpliedExpectations, sumTrailingEps } from "../../math/implied-expectations";
import { calculateValuationScenarios } from "../../math/valuation-scenarios";
import type { SecSnapshot, ThesisDetail } from "../../schemas/research";
import { SAMPLE_BRIEF_MU } from "./briefs/brief-mu";
import { SAMPLE_BRIEF_NVDA } from "./briefs/brief-nvda";
import type { SampleBrief } from "./briefs/brief-types";
import { SEED_SEC_MU } from "./seed-sec";
import { SEED_SEC_NVDA } from "./seed-sec-nvda";
import { SEED_THESIS_RECORDS } from "./seed-theses";
import { SEED_THESIS_NVDA } from "./seed-thesis-nvda";
import type { SeedThesisRecord } from "./seed-types";

export type { SampleBrief, SamplePoint } from "./briefs/brief-types";

const SAMPLE_AS_OF = "2026-12-24";

export interface StaticSampleDossier {
  slug: string;
  asOfDate: string;
  thesis: ThesisDetail;
  secSnapshot: SecSnapshot | null;
  marginOfSafetyPct: number | null;
  hurdleEntry15: number | null;
  trailingEps: number | null;
  impliedEpsAtBasePe: number | null;
  brief: SampleBrief;
}

function hydrateSeedThesis(seed: SeedThesisRecord): ThesisDetail {
  const valuationInput = {
    currentPrice: seed.currentPrice,
    horizonYears: seed.horizonYears,
    bear: {
      eps: seed.valuationInput.bearEps,
      peMultiple: seed.valuationInput.bearPe,
      probability: 0.25,
    },
    base: {
      eps: seed.valuationInput.baseEps,
      peMultiple: seed.valuationInput.basePe,
      probability: 0.5,
    },
    bull: {
      eps: seed.valuationInput.bullEps,
      peMultiple: seed.valuationInput.bullPe,
      probability: 0.25,
    },
  };
  const valuation = calculateValuationScenarios(valuationInput);
  return {
    id: seed.id,
    indexLabel: String(seed.indexOrder).padStart(2, "0"),
    ticker: seed.ticker,
    companyName: seed.companyName,
    sectorTag: seed.sectorTag,
    currentPrice: seed.currentPrice,
    horizonYears: seed.horizonYears,
    horizonLabel: `${seed.horizonYears} 年视角`,
    portfolioRole: seed.portfolioRole ?? "core",
    currentWeightPct: seed.currentWeightPct ?? 0,
    targetMaxWeightPct: seed.targetMaxWeightPct ?? 15,
    avgCostBasis: seed.avgCostBasis ?? null,
    convictionSummary: seed.convictionSummary,
    status: seed.status,
    lastReviewedAt: seed.lastReviewedLabel,
    updatedAt: `${SAMPLE_AS_OF}T21:00:00.000Z`,
    businessFilter: seed.businessFilter,
    hypotheses: [...seed.hypotheses],
    catalysts: seed.catalysts ?? [],
    crossChecks: seed.crossChecks,
    valuationInput,
    valuationModelMode: "pe",
    valuationDriverInputs: {},
    valuation,
    priceHistory: seed.valuationInput.priceHistory,
    disciplineEntries: seed.disciplineEntries.map((d) => ({ ...d, createdAt: SAMPLE_AS_OF })),
  };
}

function buildDossier(
  slug: string,
  seed: SeedThesisRecord,
  sec: SecSnapshot,
  brief: SampleBrief,
): StaticSampleDossier {
  const thesis = hydrateSeedThesis(seed);
  const trailingEps = sumTrailingEps(sec.quarterlies);
  const exp = calculateImpliedExpectations({ summary: thesis.valuation, trailingEps });
  return {
    slug,
    asOfDate: SAMPLE_AS_OF,
    thesis,
    secSnapshot: sec,
    marginOfSafetyPct: exp.marginOfSafetyPct,
    hurdleEntry15: exp.hurdleEntry15,
    trailingEps,
    impliedEpsAtBasePe: exp.impliedEpsAtBasePe,
    brief,
  };
}

const SAMPLE_MAP: Readonly<Record<string, StaticSampleDossier>> = {
  nvda: buildDossier("nvda", SEED_THESIS_NVDA, SEED_SEC_NVDA, SAMPLE_BRIEF_NVDA),
  ...(SEED_THESIS_RECORDS[0]
    ? { mu: buildDossier("mu", SEED_THESIS_RECORDS[0], SEED_SEC_MU, SAMPLE_BRIEF_MU) }
    : {}),
};

export const SAMPLE_DOSSIER_SLUGS = Object.keys(SAMPLE_MAP) as readonly string[];

export function getStaticSampleDossier(slug: string): StaticSampleDossier | null {
  const key = slug.trim().toLowerCase();
  return SAMPLE_MAP[key] ?? null;
}
