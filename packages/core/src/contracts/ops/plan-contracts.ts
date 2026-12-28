import { z } from "zod";
import { PLAN_IDS } from "../../billing/entitlements";

const UsageMeterSchema = z.object({
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
});

export const AccountPlanResponseSchema = z.object({
  plan: z.enum(PLAN_IDS),
  via: z.enum(["default", "user", "org"]),
  orgName: z.string().nullable(),
  endsAt: z.string().nullable(),
  hostedAiAvailable: z.boolean(),
  usage: z.object({
    hostedAiToday: UsageMeterSchema,
    mcpConnections: UsageMeterSchema,
    accessTokens: UsageMeterSchema,
  }),
});
export type AccountPlanResponse = z.infer<typeof AccountPlanResponseSchema>;
