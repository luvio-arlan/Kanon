import { STARTER_CONVICTION_PREFIX } from "../../../math/research-readiness";
import { roundTo } from "../../../math/valuation-scenarios";
import type { CreateThesisInputSchema, StarterHypothesisDraft } from "../../../schemas/research";

export function buildStarterHypotheses(
  thesisId: string,
  companyName: string,
  drafts?: ReadonlyArray<StarterHypothesisDraft>,
) {
  const mk = (i: number, title: string, metricLabel: string, threshold: string, note: string) => ({
    id: `${thesisId}-h${i + 1}`,
    thesisId,
    sortOrder: i,
    title,
    metricLabel,
    threshold,
    status: "watching" as const,
    note,
  });
  if (drafts && drafts.length === 3) {
    return drafts.map((d, i) => mk(i, d.title, d.metricLabel, d.threshold, ""));
  }
  return [
    mk(0, `${companyName} 核心产品保持份额扩张与定价权`, "核心业务营收增速", "> 15% 同比", ""),
    mk(1, "毛利率与自由现金流维持护城河水准", "毛利率 / FCF", "不低于近 3 年中枢", ""),
    mk(2, "管理层资本配置纪律清晰且无盲目并购", "ROIC / 回购节奏", "ROIC > 18%", ""),
  ];
}

/**
 * Starter valuation is deliberately neutral: all three cases price the stock where it trades today
 * (reported EPS × the multiple the market pays), so a new dossier shows 0% edge until the user
 * calibrates it — never an invented growth story, and never counted as a finished step.
 */
export function buildStarterValuation(
  thesisId: string,
  price: number,
  latestSecEps?: number,
  priceHistory?: ReadonlyArray<{ label: string; price: number }>,
) {
  const eps = latestSecEps && latestSecEps > 0 ? latestSecEps : roundTo(price / 20, 2);
  const pe = Math.min(500, Math.max(1, roundTo(price / eps, 1)));
  return {
    thesisId,
    bearEps: eps,
    bearPe: pe,
    bearProb: 0.25,
    baseEps: eps,
    basePe: pe,
    baseProb: 0.5,
    bullEps: eps,
    bullPe: pe,
    bullProb: 0.25,
    priceHistory:
      priceHistory && priceHistory.length >= 2
        ? [...priceHistory]
        : [
            { label: "6M前", price: roundTo(price * 0.88, 2) },
            { label: "4M前", price: roundTo(price * 0.94, 2) },
            { label: "2M前", price: roundTo(price * 0.97, 2) },
            { label: "现价", price: roundTo(price, 2) },
          ],
  };
}

export function buildNewThesisRow(
  id: string,
  userId: string,
  indexOrder: number,
  parsed: ReturnType<typeof CreateThesisInputSchema.parse>,
) {
  return {
    id,
    userId,
    indexOrder,
    ticker: parsed.ticker,
    companyName: parsed.companyName,
    sectorTag: parsed.sectorTag,
    currentPrice: parsed.currentPrice,
    horizonYears: 3,
    convictionSummary:
      parsed.convictionSummary ??
      `${STARTER_CONVICTION_PREFIX}${parsed.companyName}（${parsed.ticker}）的核心护城河与 3 年盈利驱动逻辑。`,
    status: "active" as const,
    businessFilter: {
      recurringRevenue: "watch" as const,
      pricingPower: "watch" as const,
      capitalReturn: "watch" as const,
      governance: "watch" as const,
      notes: "",
      vetoReason: "",
      consensusView: "",
      variantPerception: "",
      keyDebate: "",
      preMortem: "",
    },
    lastReviewedLabel: "刚刚创建 · 待初筛",
  };
}
