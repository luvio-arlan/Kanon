import { AccountPlanResponseSchema } from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export const apiLoadAccountPlan = () =>
  kanonFetch("/api/account/plan", AccountPlanResponseSchema, {
    fallbackError: "方案读取失败，请稍后重试。",
  });
