import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { DisciplineDecision } from "../contracts/discipline/discipline-contracts";
import {
  EARNINGS_DELTA_FORMULA_VERSION,
  type EarningsComparisonItem,
  type EarningsDeltaStatus,
  type EarningsDeltaVerdict,
  type EarningsFiscalPeriod,
  type EarningsPostDelta,
  type EarningsPreSnapshot,
  type EarningsRevisionEntry,
  type EarningsSignReceipt,
  type EarningsSourceStage,
} from "../contracts/earnings";
import type { HypothesisStatus } from "../schemas/thesis";
import { kanonThesisChildPolicies } from "./repositories/security/rls-policies";

export type HypothesisEventSource = "step_edit" | "quarterly_review" | "agent_apply" | "import";

export interface DecisionSnapshotPayload {
  thesisId: string;
  ticker: string;
  convictionSummary: string;
  bearTargetPrice: number;
  baseTargetPrice: number;
  bullTargetPrice: number;
  hypotheses: Array<{ id: string; title: string; status: HypothesisStatus; threshold: string }>;
}

const ownOrSys = sql`kanon_rls_is_system() OR kanon_rls_open() OR user_id = kanon_rls_uid()`;
const ownReadableOrSys = sql`kanon_rls_is_system() OR kanon_rls_open() OR (user_id = kanon_rls_uid() AND kanon_thesis_readable(thesis_id))`;
const readThesisOrSnapshotOrSys = sql`kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_readable(thesis_id) OR EXISTS (SELECT 1 FROM decision_snapshots ds WHERE ds.thesis_id = hypothesis_status_events.thesis_id AND ds.user_id = kanon_rls_uid())`;
const writeThesisOrSys = sql`kanon_rls_is_system() OR kanon_rls_open() OR kanon_thesis_writable(thesis_id)`;

/** Immutable decision snapshot locked atomically at buy execution (S3). */
export const decisionSnapshotsTable = pgTable(
  "decision_snapshots",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    transactionId: text("transaction_id").notNull().unique(),
    userId: text("user_id").notNull(),
    thesisId: text("thesis_id").notNull(),
    ticker: text("ticker").notNull(),
    tradeDate: text("trade_date").notNull(),
    snapshotHash: text("snapshot_hash").notNull(),
    decisionFrozenAt: timestamp("decision_frozen_at", { withTimezone: true }),
    isBackfilled: boolean("is_backfilled"),
    payloadJson: jsonb("payload_json").$type<DecisionSnapshotPayload>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_decision_snapshots_user_ticker").on(table.userId, table.ticker, table.tradeDate),
    index("idx_decision_snapshots_thesis").on(table.thesisId),
    index("idx_decision_snapshots_thesis_user").on(table.thesisId, table.userId),
    pgPolicy("kanon_decision_snapshots_select", { for: "select", using: ownOrSys }),
    pgPolicy("kanon_decision_snapshots_insert", { for: "insert", withCheck: ownReadableOrSys }),
  ],
).enableRLS();

/** Append-only audit log of every hypothesis status transition for PIT attribution (S3). */
export const hypothesisStatusEventsTable = pgTable(
  "hypothesis_status_events",
  {
    id: text("id").primaryKey(),
    thesisId: text("thesis_id").notNull(),
    hypothesisId: text("hypothesis_id").notNull(),
    fromStatus: text("from_status").$type<HypothesisStatus | null>(),
    toStatus: text("to_status").$type<HypothesisStatus>().notNull(),
    source: text("source").$type<HypothesisEventSource>().notNull(),
    actorUserId: text("actor_user_id"),
    note: text("note").notNull().default(""),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_hyp_events_thesis_time").on(table.thesisId, table.recordedAt),
    index("idx_hyp_events_hyp_time").on(table.hypothesisId, table.recordedAt),
    pgPolicy("kanon_hyp_events_select", { for: "select", using: readThesisOrSnapshotOrSys }),
    pgPolicy("kanon_hyp_events_insert", { for: "insert", withCheck: writeThesisOrSys }),
  ],
).enableRLS();

export const earningsDeltasTable = pgTable(
  "earnings_deltas",
  {
    id: text("id").primaryKey(),
    thesisId: text("thesis_id").notNull(),
    fiscalYear: integer("fiscal_year").notNull(),
    fiscalPeriod: text("fiscal_period").$type<EarningsFiscalPeriod>().notNull(),
    status: text("status").$type<EarningsDeltaStatus>().notNull().default("open"),
    latestStage: text("latest_stage")
      .$type<EarningsSourceStage>()
      .notNull()
      .default("press_release"),
    preSnapshotJson: jsonb("pre_snapshot_json").$type<EarningsPreSnapshot>().notNull(),
    revisionsJson: jsonb("revisions_json").$type<EarningsRevisionEntry[]>().notNull().default([]),
    comparisonsJson: jsonb("comparisons_json")
      .$type<EarningsComparisonItem[]>()
      .notNull()
      .default([]),
    postDeltaJson: jsonb("post_delta_json").$type<EarningsPostDelta>().notNull(),
    verdict: text("verdict").$type<EarningsDeltaVerdict | null>(),
    rationale: text("rationale").notNull().default(""),
    dissentNote: text("dissent_note").notNull().default(""),
    signedBy: text("signed_by"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    replayHash: text("replay_hash"),
    signHistoryJson: jsonb("sign_history_json")
      .$type<EarningsSignReceipt[]>()
      .notNull()
      .default([]),
    formulaVersion: text("formula_version").notNull().default(EARNINGS_DELTA_FORMULA_VERSION),
    openIdempotencyKey: text("open_idempotency_key"),
    signIdempotencyKey: text("sign_idempotency_key"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_earnings_deltas_event").on(
      table.thesisId,
      table.fiscalYear,
      table.fiscalPeriod,
    ),
    uniqueIndex("idx_earnings_deltas_sign_idemp")
      .on(table.thesisId, table.signIdempotencyKey)
      .where(sql`${table.signIdempotencyKey} IS NOT NULL`),
    index("idx_earnings_deltas_thesis_updated").on(table.thesisId, table.updatedAt.desc()),
    ...kanonThesisChildPolicies("earnings_deltas"),
  ],
).enableRLS();

/** WP3 append-only answer to a discipline alert (0051); UPDATE / DELETE / TRUNCATE rejected by trigger. */
export const disciplineDecisionsTable = pgTable(
  "discipline_decisions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    inboxItemId: text("inbox_item_id").notNull(),
    ruleKind: text("rule_kind").notNull(),
    thesisId: text("thesis_id"),
    ticker: text("ticker"),
    alertTitle: text("alert_title").notNull(),
    decision: text("decision").$type<DisciplineDecision>().notNull(),
    reason: text("reason").notNull().default(""),
    priceAtDecision: doublePrecision("price_at_decision"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("idx_discipline_decisions_user_item").on(t.userId, t.inboxItemId),
    index("idx_discipline_decisions_user_created").on(t.userId, t.createdAt),
    check("discipline_decisions_decision_check", sql`${t.decision} IN ('executed', 'dismissed')`),
    check(
      "discipline_decisions_reason_check",
      sql`char_length(${t.reason}) <= 500 AND (${t.decision} <> 'dismissed' OR char_length(btrim(${t.reason})) > 0)`,
    ),
    pgPolicy("kanon_rls_discipline_decisions_select", { for: "select", using: ownOrSys }),
    pgPolicy("kanon_rls_discipline_decisions_insert", { for: "insert", withCheck: ownOrSys }),
  ],
).enableRLS();
