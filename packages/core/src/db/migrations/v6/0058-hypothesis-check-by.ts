/**
 * Migration 0058 · Hypothesis check date: the day by which a hypothesis should have an answer.
 * Expand-only and nullable, so existing rows keep reading as "no date set".
 */
export const KANON_HYPOTHESIS_CHECK_BY_SQL = `
ALTER TABLE hypotheses ADD COLUMN IF NOT EXISTS check_by TEXT;
`;
