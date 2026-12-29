import { KANON_MCP_CONNECTIONS_SQL } from "./0055-mcp-connections";
import { KANON_GENERAL_LEDGER_SQL } from "./0056-general-ledger";
import { KANON_SUBSCRIPTIONS_SQL } from "./0057-subscriptions";
import { KANON_HYPOTHESIS_CHECK_BY_SQL } from "./0058-hypothesis-check-by";
import { KANON_REVIEW_TARGET_NULLABLE_SQL } from "./0059-review-target-nullable";

export const KANON_V6_MIGRATIONS: ReadonlyArray<{
  id: string;
  description: string;
  sql: string;
}> = [
  {
    id: "0055_mcp_connections",
    description:
      "Expand-only mcp_connections (a user's own MCP servers, encrypted credentials, per-tool allow list) with user-owned RLS (55/55)",
    sql: KANON_MCP_CONNECTIONS_SQL,
  },
  {
    id: "0056_general_ledger",
    description:
      "Expand-only append-only double-entry journal_postings (exact NUMERIC, deferred balance constraint, one-off backfill) and ledger CHECK constraints with user-owned RLS (56/56)",
    sql: KANON_GENERAL_LEDGER_SQL,
  },
  {
    id: "0057_subscriptions",
    description:
      "Expand-only subscriptions (plan and window per user or organization) with member read and system-only write RLS (57/57)",
    sql: KANON_SUBSCRIPTIONS_SQL,
  },
  {
    id: "0058_hypothesis_check_by",
    description: "Expand-only hypotheses.check_by: the date a hypothesis should be settled (58/58)",
    sql: KANON_HYPOTHESIS_CHECK_BY_SQL,
  },
  {
    id: "0059_review_target_nullable",
    description:
      "Nullable quarterly_reviews.base_target_at_review: no target while scenarios are unset, with a one-off cleanup of saved placeholders (59/59)",
    sql: KANON_REVIEW_TARGET_NULLABLE_SQL,
  },
];
