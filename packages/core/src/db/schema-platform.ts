import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  IntakeAdoptTarget,
  IntakeBasis,
  IntakeCandidateStatus,
  IntakeMetric,
  IntakeSourceKind,
  IntakeUnit,
} from "../contracts/intel";
import type { BacktestConfig, BacktestStrategyKind } from "../contracts/lab";
import type { FeedbackContext, FeedbackNoteStatus } from "../contracts/ops/feedback-contracts";
import type { UsageKind } from "../contracts/ops/usage-limits";
import type { StrategyLabResult } from "../math/backtest";
import {
  kanonSystemOnlyPolicy,
  kanonThesisChildPolicies,
  kanonUserOwnedPolicies,
} from "./repositories/security/rls-policies";

export type AppErrorSource = "server" | "client" | "job";

export const aiUsageTable = pgTable(
  "ai_usage",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    thesisId: text("thesis_id"),
    route: text("route").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    costUsd: doublePrecision("cost_usd").notNull().default(0),
    keySource: text("key_source").$type<"byok" | "hosted">(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_ai_usage_user_created").on(table.userId, table.createdAt),
    ...kanonUserOwnedPolicies("ai_usage"),
  ],
).enableRLS();

export const userAiCredentialsTable = pgTable(
  "user_ai_credentials",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    provider: text("provider").notNull(),
    label: text("label").notNull().default(""),
    encryptedApiKey: text("encrypted_api_key").notNull(),
    keyHint: text("key_hint").notNull(),
    baseUrl: text("base_url"),
    defaultModel: text("default_model"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_user_ai_creds_user_provider").on(table.userId, table.provider),
    ...kanonUserOwnedPolicies("user_ai_credentials"),
  ],
).enableRLS();

export const appErrorEventsTable = pgTable(
  "app_error_events",
  {
    fingerprint: text("fingerprint").notNull(),
    day: text("day").notNull(),
    source: text("source").$type<AppErrorSource>().notNull(),
    route: text("route").notNull(),
    code: text("code").notNull(),
    sampleRequestId: text("sample_request_id"),
    count: integer("count").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.fingerprint, table.day] }),
    index("idx_app_error_events_last_seen").on(table.lastSeenAt),
    ...kanonSystemOnlyPolicy("app_error_events"),
  ],
).enableRLS();

export const intakeDocumentsTable = pgTable(
  "intake_documents",
  {
    id: text("id").primaryKey(),
    thesisId: text("thesis_id").notNull(),
    title: text("title").notNull(),
    sourceKind: text("source_kind").$type<IntakeSourceKind>().notNull(),
    docVersion: text("doc_version").notNull().default("v1"),
    authorized: boolean("authorized").notNull().default(false),
    llmOutboundAllowed: boolean("llm_outbound_allowed").notNull().default(false),
    pageCount: integer("page_count").notNull().default(1),
    excerpt: text("excerpt").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_intake_documents_thesis_created").on(table.thesisId, table.createdAt),
    ...kanonThesisChildPolicies("intake_documents"),
  ],
).enableRLS();

export const intakeCandidatesTable = pgTable(
  "intake_candidates",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => intakeDocumentsTable.id, { onDelete: "cascade" }),
    thesisId: text("thesis_id").notNull(),
    docVersion: text("doc_version").notNull(),
    page: integer("page").notNull(),
    tableOrRow: text("table_or_row").notNull(),
    quote: text("quote").notNull(),
    metric: text("metric").$type<IntakeMetric>().notNull(),
    value: doublePrecision("value"),
    unit: text("unit").$type<IntakeUnit>().notNull(),
    currency: text("currency").notNull(),
    period: text("period").notNull(),
    basis: text("basis").$type<IntakeBasis>().notNull().default("unspecified"),
    status: text("status").$type<IntakeCandidateStatus>().notNull().default("ready"),
    reason: text("reason"),
    adoptedTarget: text("adopted_target").$type<IntakeAdoptTarget>(),
    adoptedRefId: text("adopted_ref_id"),
    adoptedAt: timestamp("adopted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_intake_candidates_thesis_doc").on(table.thesisId, table.documentId),
    ...kanonThesisChildPolicies("intake_candidates"),
  ],
).enableRLS();

export const feedbackNotesTable = pgTable(
  "feedback_notes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    route: text("route").notNull(),
    contextJson: jsonb("context_json").$type<FeedbackContext>().notNull(),
    body: text("body").notNull(),
    status: text("status").$type<FeedbackNoteStatus>().notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_feedback_notes_status_created").on(t.status, t.createdAt),
    index("idx_feedback_notes_user_created").on(t.userId, t.createdAt),
    check("feedback_notes_status_check", sql`${t.status} IN ('open', 'fixed', 'wontfix')`),
    check("feedback_notes_body_check", sql`octet_length(${t.body}) BETWEEN 1 AND 4096`),
    ...kanonUserOwnedPolicies("feedback_notes"),
  ],
).enableRLS();

export const usageCountersTable = pgTable(
  "usage_counters",
  {
    userId: text("user_id").notNull(),
    day: text("day").notNull(),
    kind: text("kind").$type<UsageKind>().notNull(),
    name: text("name").notNull(),
    count: integer("count").notNull().default(0),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day, t.kind, t.name] }),
    index("idx_usage_counters_day").on(t.day),
    check("usage_counters_kind_check", sql`${t.kind} IN ('view', 'action')`),
    check("usage_counters_count_check", sql`${t.count} >= 0`),
    ...kanonUserOwnedPolicies("usage_counters"),
  ],
).enableRLS();

export const backtestRunsTable = pgTable(
  "backtest_runs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    experimentId: text("experiment_id").notNull(),
    ticker: text("ticker").notNull(),
    strategyKind: text("strategy_kind").$type<BacktestStrategyKind>().notNull(),
    configJson: jsonb("config_json").$type<BacktestConfig>().notNull(),
    resultJson: jsonb("result_json").$type<StrategyLabResult>().notNull(),
    trialCount: integer("trial_count").notNull().default(0),
    trialSharpes: jsonb("trial_sharpes").$type<number[]>().notNull().default([]),
    priceSource: text("price_source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_backtest_runs_user_created").on(t.userId, t.createdAt),
    index("idx_backtest_runs_user_experiment").on(t.userId, t.experimentId, t.createdAt),
    check("backtest_runs_trial_count_check", sql`${t.trialCount} >= 0`),
    check(
      "backtest_runs_strategy_kind_check",
      sql`${t.strategyKind} IN ('dca', 'value_averaging', 'periodic_rebalance', 'valuation_band', 'thesis_rule')`,
    ),
    ...kanonUserOwnedPolicies("backtest_runs"),
  ],
).enableRLS();
