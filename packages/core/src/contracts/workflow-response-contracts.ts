import { z } from "zod";
import { DisciplineDecisionRowSchema } from "./discipline/discipline-contracts";

export const InboxItemRowSchema = z.object({
  id: z.string(),
  thesisId: z.string().nullable().optional(),
  kind: z.string(),
  severity: z.enum(["critical", "warn", "info"]),
  title: z.string(),
  body: z.string(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
  decision: DisciplineDecisionRowSchema.nullable().optional(),
});

export const AlertRuleRowSchema = z.object({
  id: z.string(),
  thesisId: z.string().nullable().optional(),
  kind: z.enum([
    "price_hurdle",
    "pe_band_breach",
    "forecast_due",
    "form8k_redflag",
    "irr_ladder_entry",
    "kpi_falsified",
    "position_limit_breach",
    "review_overdue",
  ]),
  configJson: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean(),
});

export const InboxLoadResponseSchema = z.object({
  items: z.array(InboxItemRowSchema),
  rules: z.array(AlertRuleRowSchema).optional(),
  calendarConfigured: z.boolean().optional(),
});

export const AlertRuleUpsertResponseSchema = z.object({
  ruleId: z.string(),
});

export const CalendarRotateResponseSchema = z.object({
  calendarToken: z.string().min(1),
});

export const GenericOkResponseSchema = z.object({
  ok: z.boolean(),
});

export const LedgerTransactionRowSchema = z.object({
  id: z.string(),
  thesisId: z.string().nullable(),
  ticker: z.string(),
  action: z.enum(["deposit", "withdraw", "buy", "sell", "dividend"]),
  quantity: z.number(),
  price: z.number(),
  fees: z.number(),
  tradeDate: z.string(),
  tradeCurrency: z.string().nullable(),
  fxToBase: z.number().nullable(),
  reversesTxId: z.string().nullable(),
});
export type LedgerTransactionRow = z.infer<typeof LedgerTransactionRowSchema>;

export const TrialBalanceSchema = z.object({
  capital: z.number(),
  cash: z.number(),
  securitiesAtCost: z.number(),
  realizedPnl: z.number(),
  dividendIncome: z.number(),
  fees: z.number(),
  entryCount: z.number(),
  balanced: z.boolean(),
  cashDifference: z.number(),
  costDifference: z.number(),
});

export const LedgerAccountListResponseSchema = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      baseCurrency: z.string(),
      ledgerInconsistent: z.boolean(),
      cashBalance: z.number(),
      noLeverageAcknowledgedAt: z.string().nullable().optional(),
      transactions: z.array(LedgerTransactionRowSchema),
      positions: z.array(
        z.object({
          ticker: z.string(),
          shares: z.number(),
          avgCostBasis: z.number(),
          totalCost: z.number(),
        }),
      ),
      trialBalance: TrialBalanceSchema,
    }),
  ),
});

export const LedgerAccountCreateResponseSchema = z.object({
  account: z.object({ id: z.string() }),
});

export const LedgerTransactionCreateResponseSchema = z.object({
  result: z.object({ transactionId: z.string() }),
});

export const ForecastListResponseSchema = z.object({
  forecasts: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      probabilitiesJson: z.array(z.number()),
      resolveBy: z.string(),
      lockedHash: z.string(),
      outcomeJson: z.object({ outcomeIndex: z.number(), note: z.string().optional() }).nullable(),
    }),
  ),
  resolvedCount: z.number().int().nonnegative().optional(),
  brierScore: z.number().nullable(),
  logLoss: z.number().nullable().optional(),
});

export const IcApprovalsListResponseSchema = z.object({
  approvals: z.array(
    z.object({
      id: z.string(),
      orgId: z.string().nullable().optional(),
      state: z.enum(["draft", "in_review", "approved", "rejected", "archived"]),
      submittedBy: z.string().optional(),
      decidedBy: z.string().nullable().optional(),
      decisionNote: z.string(),
      snapshotHash: z.string().optional(),
      createdAt: z.string(),
      updatedAt: z.string().optional(),
    }),
  ),
});

export const ForecastCreateResponseSchema = z.object({
  forecast: z.object({ id: z.string(), lockedHash: z.string() }),
});

export const IcApprovalMutationResponseSchema = z.object({
  approval: z.object({ id: z.string(), state: z.string() }),
});

export const ModelVersionsListResponseSchema = z.object({
  versions: z.array(
    z.object({
      id: z.string(),
      versionNum: z.number(),
      label: z.string(),
      createdAt: z.string(),
      outputs: z.record(z.string(), z.unknown()),
      modelKind: z.string().optional(),
      inputs: z.record(z.string(), z.unknown()).optional(),
      notes: z.string().optional(),
    }),
  ),
});

export const ModelVersionSaveResponseSchema = z.object({
  version: z.object({
    id: z.string(),
    versionNum: z.number(),
    label: z.string().optional(),
    modelKind: z.string().optional(),
    inputs: z.record(z.string(), z.unknown()).optional(),
    outputs: z.record(z.string(), z.unknown()).optional(),
    createdAt: z.string().optional(),
  }),
});

export const OrgsLoadResponseSchema = z.object({
  organizations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      role: z.enum(["owner", "pm", "analyst", "viewer", "compliance"]),
    }),
  ),
  restrictedByOrg: z.array(
    z.object({
      orgId: z.string(),
      tickers: z.array(
        z.object({
          ticker: z.string(),
          reason: z.string(),
          addedAt: z.string(),
        }),
      ),
    }),
  ),
  membersByOrg: z.array(
    z.object({
      orgId: z.string(),
      members: z.array(
        z.object({
          userId: z.string(),
          role: z.enum(["owner", "pm", "analyst", "viewer", "compliance"]),
        }),
      ),
    }),
  ),
  recentAuditLogs: z.array(
    z.object({
      id: z.string(),
      action: z.string(),
      targetType: z.string(),
      targetId: z.string(),
      entryHash: z.string().optional(),
      createdAt: z.string(),
    }),
  ),
  pendingInvitations: z
    .array(
      z.object({
        id: z.string(),
        orgId: z.string(),
        orgName: z.string(),
        role: z.enum(["owner", "pm", "analyst", "viewer", "compliance"]),
        expiresAt: z.string(),
      }),
    )
    .optional(),
});

export const OrgCreateResponseSchema = z.object({
  organization: z.object({ id: z.string(), name: z.string() }),
});

export const OrgMemberAddResponseSchema = z.object({
  accepted: z.boolean(),
  message: z.string(),
});

export const OrgAcceptInviteResponseSchema = z.object({
  membership: z.object({ orgId: z.string(), role: z.string() }),
});

export const OrgRestrictResponseSchema = z.object({
  restricted: z.object({ ticker: z.string() }),
});
