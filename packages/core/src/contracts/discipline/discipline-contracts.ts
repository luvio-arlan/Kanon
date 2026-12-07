import { z } from "zod";

/** WP3 discipline alert kinds evaluated by `/api/internal/jobs/tick` (pure math in `math/discipline`). */
export const DISCIPLINE_RULE_KINDS = [
  "irr_ladder_entry",
  "kpi_falsified",
  "position_limit_breach",
  "review_overdue",
] as const;
export type DisciplineRuleKind = (typeof DISCIPLINE_RULE_KINDS)[number];

/** Inbox alert kinds that carry the 「已执行」/「忽略」 decision loop (forecast_due closes in Step 5). */
export const DECISION_ELIGIBLE_KINDS = [
  ...DISCIPLINE_RULE_KINDS,
  "price_hurdle",
  "pe_band_breach",
  "form8k_redflag",
] as const;

export function isDecisionEligibleKind(kind: string): boolean {
  return (DECISION_ELIGIBLE_KINDS as readonly string[]).includes(kind);
}

export const DISCIPLINE_DECISIONS = ["executed", "dismissed"] as const;
export type DisciplineDecision = (typeof DISCIPLINE_DECISIONS)[number];
export const DISCIPLINE_REASON_MAX_CHARS = 500;

const InboxItemIdSchema = z.string().trim().min(1, "缺少提醒 ID。").max(80);

export const DisciplineDecisionRequestSchema = z.discriminatedUnion("decision", [
  z.object({ inboxItemId: InboxItemIdSchema, decision: z.literal("executed") }).strict(),
  z
    .object({
      inboxItemId: InboxItemIdSchema,
      decision: z.literal("dismissed"),
      reason: z.string().trim().min(1, "忽略须填写理由。").max(DISCIPLINE_REASON_MAX_CHARS),
    })
    .strict(),
]);
export type DisciplineDecisionRequest = z.infer<typeof DisciplineDecisionRequestSchema>;

/** Ledger form prefill for 「已执行」: the user still places the order at their own broker. */
export const LedgerPrefillSchema = z.object({
  ticker: z.string(),
  thesisId: z.string().nullable(),
  action: z.enum(["buy", "sell"]).nullable(),
});
export type LedgerPrefill = z.infer<typeof LedgerPrefillSchema>;

export const DisciplineDecisionRowSchema = z.object({
  decision: z.enum(DISCIPLINE_DECISIONS),
  reason: z.string(),
  createdAt: z.string(),
});
export type DisciplineDecisionRow = z.infer<typeof DisciplineDecisionRowSchema>;

export const DisciplineDecisionResponseSchema = DisciplineDecisionRowSchema.extend({
  id: z.string(),
  prefill: LedgerPrefillSchema.nullable(),
});
