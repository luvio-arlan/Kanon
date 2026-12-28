import {
  buildWeeklyIcDigest,
  calculatePortfolioCalibration,
  type QuarterlyReview,
  repriceWithQuotes,
  type ThesisDetail,
} from "@kanon/core";
import { type KanonDb, listQuarterlyReviewsByThesisIds, listTheses } from "@kanon/core/db";
import type { LiveQuotes } from "../mcp/_mcp-pricing";

export async function loadCalibrationInputs(db: KanonDb, userId: string) {
  const theses = await listTheses(db, userId);
  const reviews = await listQuarterlyReviewsByThesisIds(
    db,
    theses.map((t) => t.id),
  );
  return { theses, reviews };
}

export function buildCalibrationPayload(
  theses: readonly ThesisDetail[],
  reviews: readonly QuarterlyReview[],
  quotes: LiveQuotes,
) {
  const reviewsByThesis = new Map<string, QuarterlyReview[]>();
  for (const review of reviews) {
    const bucket = reviewsByThesis.get(review.thesisId);
    if (bucket) bucket.push(review);
    else reviewsByThesis.set(review.thesisId, [review]);
  }
  const livePrices = Object.fromEntries(
    Object.entries(quotes).map(([ticker, quote]) => [ticker, quote.effectivePrice]),
  );
  const calibration = calculatePortfolioCalibration(theses, reviewsByThesis, livePrices);
  const digest = buildWeeklyIcDigest(repriceWithQuotes(theses, quotes), calibration);
  return { calibration, digest };
}
