import { type AccountPlan, type KanonDb, resolveAccountPlan } from "@kanon/core/db";

function freeHostedDailyCalls(): number | null {
  const raw = process.env.KANON_HOSTED_AI_DAILY_CALLS?.trim();
  if (!raw) return null;
  // @kanon-validated: operator environment value, integer and range checked below
  const calls = Number(raw);
  return Number.isInteger(calls) && calls >= 0 ? calls : null;
}

export function loadAccountPlan(db: KanonDb, userId: string): Promise<AccountPlan> {
  return resolveAccountPlan(db, userId, { freeHostedAiDailyCalls: freeHostedDailyCalls() });
}
