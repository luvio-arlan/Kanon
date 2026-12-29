/**
 * Migration 0059 · A quarterly review written before the scenarios are set has no target price.
 * Relaxes NOT NULL, then clears placeholder targets saved by earlier versions: the review's own
 * revision (the first one recorded after it) shows bear, base and bull at the same price.
 */
export const KANON_REVIEW_TARGET_NULLABLE_SQL = `
ALTER TABLE quarterly_reviews ALTER COLUMN base_target_at_review DROP NOT NULL;

UPDATE quarterly_reviews AS review
SET base_target_at_review = NULL
WHERE review.base_target_at_review IS NOT NULL
  AND (
    SELECT ABS((paired.snapshot_json->>'baseTarget')::float8 - review.base_target_at_review) < 0.005
      AND ABS((paired.snapshot_json->>'bearTarget')::float8 - review.base_target_at_review) < 0.005
      AND ABS((paired.snapshot_json->>'bullTarget')::float8 - review.base_target_at_review) < 0.005
    FROM thesis_revisions AS paired
    WHERE paired.thesis_id = review.thesis_id
      AND paired.step = 'quarterly_review'
      AND paired.created_at >= review.created_at
    ORDER BY paired.created_at
    LIMIT 1
  );
`;
