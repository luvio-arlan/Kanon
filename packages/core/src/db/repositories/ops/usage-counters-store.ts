import { gte, sql } from "drizzle-orm";
import { normalizeUsageName, type UsageEvent } from "../../../contracts/ops/usage-contracts";
import { USAGE_EXPORT_WINDOW_DAYS, type UsageKind } from "../../../contracts/ops/usage-limits";
import type { KanonDb } from "../../bootstrap";
import { usageCountersTable } from "../../schema";

function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

export function mergeUsageEvents(
  events: readonly UsageEvent[],
): Array<{ kind: UsageKind; name: string; count: number }> {
  const merged = new Map<string, { kind: UsageKind; name: string; count: number }>();
  for (const event of events) {
    const name = normalizeUsageName(event.kind, event.name);
    if (!name) continue;
    const key = `${event.kind}\u0000${name}`;
    const prior = merged.get(key);
    if (prior) prior.count += event.count;
    else merged.set(key, { kind: event.kind, name, count: event.count });
  }
  return [...merged.values()];
}

export async function recordUsageEvents(
  db: KanonDb,
  userId: string,
  events: readonly UsageEvent[],
  now: Date = new Date(),
): Promise<number> {
  const rows = mergeUsageEvents(events);
  if (rows.length === 0) return 0;
  const day = utcDay(now);
  await db
    .insert(usageCountersTable)
    .values(rows.map((row) => ({ userId, day, ...row, lastSeenAt: now })))
    .onConflictDoUpdate({
      target: [
        usageCountersTable.userId,
        usageCountersTable.day,
        usageCountersTable.kind,
        usageCountersTable.name,
      ],
      set: {
        count: sql`${usageCountersTable.count} + excluded.count`,
        lastSeenAt: sql`excluded.last_seen_at`,
      },
    });
  return rows.length;
}

export interface UsageSummaryRow {
  kind: UsageKind;
  name: string;
  total: number;
  users: number;
  days: number;
  lastDay: string;
}

export async function listUsageSummary(
  db: KanonDb,
  now: Date = new Date(),
  windowDays: number = USAGE_EXPORT_WINDOW_DAYS,
): Promise<UsageSummaryRow[]> {
  const since = utcDay(new Date(now.getTime() - (windowDays - 1) * 86_400_000));
  const rows = await db
    .select({
      kind: usageCountersTable.kind,
      name: usageCountersTable.name,
      total: sql<number>`sum(${usageCountersTable.count})::int`,
      users: sql<number>`count(distinct ${usageCountersTable.userId})::int`,
      days: sql<number>`count(distinct ${usageCountersTable.day})::int`,
      lastDay: sql<string>`max(${usageCountersTable.day})`,
    })
    .from(usageCountersTable)
    .where(gte(usageCountersTable.day, since))
    .groupBy(usageCountersTable.kind, usageCountersTable.name);
  return rows
    .map((row) => ({
      ...row,
      total: Number(row.total),
      users: Number(row.users),
      days: Number(row.days),
    }))
    .sort(
      (a, b) => a.kind.localeCompare(b.kind) || b.total - a.total || a.name.localeCompare(b.name),
    );
}

const KIND_TITLE: Record<UsageKind, string> = { view: "页面", action: "命令" };

export function renderUsageMarkdown(
  rows: readonly UsageSummaryRow[],
  windowDays: number = USAGE_EXPORT_WINDOW_DAYS,
): string {
  const lines = ["", `# 使用计数 · 近 ${windowDays} 天`];
  if (rows.length === 0) {
    lines.push("", "暂无记录。");
    return `${lines.join("\n")}\n`;
  }
  for (const kind of ["view", "action"] as const) {
    const items = rows.filter((row) => row.kind === kind);
    if (items.length === 0) continue;
    lines.push(
      "",
      `## ${KIND_TITLE[kind]} · ${items.length}`,
      "",
      "| 名称 | 次数 | 人数 | 天数 | 最近 |",
      "| :-- | --: | --: | --: | :-- |",
    );
    for (const row of items) {
      lines.push(
        `| \`${row.name}\` | ${row.total} | ${row.users} | ${row.days} | ${row.lastDay} |`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}
