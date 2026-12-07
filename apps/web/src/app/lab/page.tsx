import { TickerSymbolSchema } from "@kanon/core";
import { listBacktestRuns } from "@kanon/core/db";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerAuthContext } from "@/app/api/_lib/auth-session";
import { withUserDb } from "@/app/api/_lib/db-context";
import { StrategyLabPage } from "@/features/strategy-lab";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "策略实验室 — KANON 卡农" };

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [auth, params] = await Promise.all([getServerAuthContext(), searchParams]);
  if (!auth.user) redirect(`/login?next=${encodeURIComponent("/lab")}`);
  const userId = auth.user.id;
  const runs = await withUserDb(userId, (tx) => listBacktestRuns(tx, userId));
  const ticker = TickerSymbolSchema.safeParse(params.ticker);
  return <StrategyLabPage initialRuns={runs} initialTicker={ticker.success ? ticker.data : ""} />;
}
