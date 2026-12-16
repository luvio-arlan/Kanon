import { KANON_WAVE_W1_INTAKE_SQL } from "./0044-wave-w1-intake";
import { KANON_WAVE_W1_EARNINGS_DELTA_SQL } from "./0045-wave-w1-earnings-delta";
import { KANON_WAVE_W2_IBKR_AND_MCP_SQL } from "./0046-wave-w2-ibkr-and-mcp";
import { KANON_WAVE_W3_RLS_CLOSURE_SQL } from "./0047-wave-w3-rls-closure";
import { KANON_WAVE_W3_PERF_INDEXES_SQL } from "./0048-wave-w3-perf-indexes";
import { KANON_SIGNUP_INVITES_SQL } from "./0049-signup-invites";
import { KANON_FEEDBACK_NOTES_SQL } from "./0050-feedback-notes";
import { KANON_DISCIPLINE_DECISIONS_SQL } from "./0051-discipline-decisions";
import { KANON_BACKTEST_RUNS_SQL } from "./0052-backtest-runs";
import { KANON_USAGE_COUNTERS_SQL } from "./0053-usage-counters";
import { KANON_RLS_INTEGRITY_AND_CASCADES_SQL } from "./0054-rls-integrity-and-cascades";

export const KANON_V5_MIGRATIONS: ReadonlyArray<{
  id: string;
  description: string;
  sql: string;
}> = [
  {
    id: "0044_wave_w1_intake",
    description:
      "Wave W1-A Verifiable Document Intake: intake_documents and intake_candidates with thesis-child RLS (42/42)",
    sql: KANON_WAVE_W1_INTAKE_SQL,
  },
  {
    id: "0045_wave_w1_earnings_delta",
    description:
      "Wave W1-C expand-only earnings_deltas change order table with multi-stage uniqueness, sign idempotency, and thesis-child RLS (43/43)",
    sql: KANON_WAVE_W1_EARNINGS_DELTA_SQL,
  },
  {
    id: "0046_wave_w2_ibkr_and_mcp",
    description:
      "Wave W2-A/B expand-only ledger entry provenance and tenant-scoped MCP proposals with RLS (44/44)",
    sql: KANON_WAVE_W2_IBKR_AND_MCP_SQL,
  },
  {
    id: "0047_wave_w3_rls_closure",
    description:
      "Wave W3 expand-only RLS closure on users, organizations, jobs, login_lockouts, and rate_limit_buckets (49/49)",
    sql: KANON_WAVE_W3_RLS_CLOSURE_SQL,
  },
  {
    id: "0048_wave_w3_perf_indexes",
    description:
      "Wave W3 expand-only composite and partial indexes on audit_log, memberships, warehouse, jobs, alerts, and ledger hot paths",
    sql: KANON_WAVE_W3_PERF_INDEXES_SQL,
  },
  {
    id: "0049_signup_invites",
    description:
      "WP1 expand-only system-only signup_invites (hash-only codes, atomic single-use consumption) with RLS (50/50)",
    sql: KANON_SIGNUP_INVITES_SQL,
  },
  {
    id: "0050_feedback_notes",
    description:
      "WP2 expand-only feedback_notes friction log (route + context, open/fixed/wontfix) with user-owned RLS (51/51)",
    sql: KANON_FEEDBACK_NOTES_SQL,
  },
  {
    id: "0051_discipline_decisions",
    description:
      "WP3 expand-only append-only discipline_decisions (executed / dismissed + reason) with user-owned select/insert RLS and UPDATE/DELETE/TRUNCATE guard (52/52)",
    sql: KANON_DISCIPLINE_DECISIONS_SQL,
  },
  {
    id: "0052_backtest_runs",
    description:
      "WP5 expand-only backtest_runs Strategy Lab history (config, result, per-trial Sharpe for experiment DSR) with user-owned RLS (53/53)",
    sql: KANON_BACKTEST_RUNS_SQL,
  },
  {
    id: "0053_usage_counters",
    description:
      "Expand-only usage_counters (per user, UTC day, view route template or action id, count) with user-owned RLS (54/54)",
    sql: KANON_USAGE_COUNTERS_SQL,
  },
  {
    id: "0054_rls_integrity_and_cascades",
    description:
      "Expand-only RLS alignment (audit_log pm/compliance read, org_invitations owner-only write) and thesis-child foreign key cascades",
    sql: KANON_RLS_INTEGRITY_AND_CASCADES_SQL,
  },
];
