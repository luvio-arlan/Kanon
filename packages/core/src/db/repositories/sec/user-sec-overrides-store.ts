import { and, eq, sql } from "drizzle-orm";
import { type SecSnapshot, SecSnapshotSchema } from "../../../schemas/research";
import { SecSourceSchema } from "../../../schemas/v4-extensions";
import { type KanonDb, runInTransaction } from "../../client";
import { userSecOverridesTable } from "../../schema";
import { getSecSnapshot } from "../discipline-mutations";
import { attachIntakePrivacy } from "./finance-visibility";

function mergeOverrideWithGlobal(
  override: typeof userSecOverridesTable.$inferSelect,
  globalSnap: SecSnapshot | null,
): SecSnapshot {
  return {
    ticker: override.ticker,
    cik: override.cik,
    entityName: override.entityName,
    source: "manual-verified",
    reportingCurrency: override.reportingCurrency ?? "USD",
    fxToUsd: override.fxToUsd ?? 1,
    adrRatio: override.adrRatio ?? 1,
    fetchedAt: override.updatedAt.toISOString(),
    filings: globalSnap?.filings ?? [],
    facts: override.facts ?? [],
    annuals: override.annuals ?? [],
    quarterlies: globalSnap?.quarterlies ?? [],
    quarterlySource: globalSnap ? SecSourceSchema.parse(globalSnap) : undefined,
    insiderSummary: globalSnap?.insiderSummary ?? null,
  };
}

export async function getSecSnapshotForUser(
  db: KanonDb,
  ticker: string,
  userId: string,
): Promise<SecSnapshot | null> {
  const normalized = ticker.trim().toUpperCase();
  if (!userId.trim()) return getSecSnapshot(db, normalized);
  const [globalSnap, overrideRows] = await Promise.all([
    getSecSnapshot(db, normalized),
    db
      .select()
      .from(userSecOverridesTable)
      .where(
        and(eq(userSecOverridesTable.userId, userId), eq(userSecOverridesTable.ticker, normalized)),
      )
      .limit(1),
  ]);
  const override = overrideRows[0];
  if (!override) return globalSnap;
  const merged = mergeOverrideWithGlobal(override, globalSnap);
  merged.annuals = await attachIntakePrivacy(db, userId, normalized, merged.annuals);
  return merged;
}

type ExpectedSnapshot = Pick<SecSnapshot, "source" | "fetchedAt"> | null;
export class ManualSnapshotConflict extends Error {
  readonly code = "STALE_MANUAL_SNAPSHOT";
  constructor() {
    super("财报在录入期间已更新，本次未保存。请保留需要的输入，刷新后核对新数据。");
  }
}

function retainEarlierDetails(input: SecSnapshot, current: SecSnapshot | null) {
  if (
    current?.source !== "manual-verified" ||
    (current.reportingCurrency ?? "USD") !== (input.reportingCurrency ?? "USD") ||
    (current.fxToUsd ?? 1) !== (input.fxToUsd ?? 1) ||
    (current.adrRatio ?? 1) !== (input.adrRatio ?? 1)
  )
    return;
  const existing = new Map(current.annuals.map((row) => [row.fiscalYear, row]));
  input.annuals = input.annuals.map((row) => {
    const old = existing.get(row.fiscalYear);
    if (!old) return row;
    return {
      ...old,
      ...row,
      operatingCashFlow: row.operatingCashFlow ?? old.operatingCashFlow,
      capex: row.capex ?? old.capex,
      periodEndDate: row.periodEndDate ?? old.periodEndDate,
      nativeValues: row.nativeValues,
      dilutedShares: row.dilutedShares ?? null,
    };
  });
}

async function checkManualBase(
  tx: KanonDb,
  userId: string,
  input: SecSnapshot,
  expected: ExpectedSnapshot,
) {
  const latest = await getSecSnapshotForUser(tx, input.ticker, userId);
  if (latest?.source !== expected?.source || latest?.fetchedAt !== expected?.fetchedAt)
    throw new ManualSnapshotConflict();
  retainEarlierDetails(input, latest);
}

export async function upsertUserSecOverride(
  db: KanonDb,
  userId: string,
  rawSnapshot: SecSnapshot,
  expected?: ExpectedSnapshot,
): Promise<SecSnapshot> {
  const parsed = SecSnapshotSchema.parse({ ...rawSnapshot, source: "manual-verified" });
  const ticker = parsed.ticker.trim().toUpperCase();
  return runInTransaction(db, async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${`sec_override:${userId}:${ticker}`}))`,
    );
    if (expected !== undefined) await checkManualBase(tx, userId, parsed, expected);
    const [saved] = await tx
      .select({
        annuals: userSecOverridesTable.annuals,
        updatedAt: userSecOverridesTable.updatedAt,
      })
      .from(userSecOverridesTable)
      .where(
        and(eq(userSecOverridesTable.userId, userId), eq(userSecOverridesTable.ticker, ticker)),
      )
      .limit(1);
    const restricted = new Set(
      saved?.annuals?.filter((row) => row.localOnly).map((row) => row.fiscalYear),
    );
    for (const year of parsed.annuals) if (restricted.has(year.fiscalYear)) year.localOnly = true;
    return writeOverride(
      tx,
      userId,
      ticker,
      parsed,
      new Date(Math.max(Date.now(), (saved?.updatedAt.getTime() ?? 0) + 1)),
    );
  });
}
async function writeOverride(
  db: KanonDb,
  userId: string,
  ticker: string,
  parsed: SecSnapshot,
  now: Date,
) {
  await db
    .insert(userSecOverridesTable)
    .values({
      userId,
      ticker,
      cik: parsed.cik,
      entityName: parsed.entityName,
      reportingCurrency: parsed.reportingCurrency ?? "USD",
      fxToUsd: parsed.fxToUsd ?? 1,
      adrRatio: parsed.adrRatio ?? 1,
      facts: parsed.facts,
      annuals: parsed.annuals,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userSecOverridesTable.userId, userSecOverridesTable.ticker],
      set: {
        cik: parsed.cik,
        entityName: parsed.entityName,
        reportingCurrency: parsed.reportingCurrency ?? "USD",
        fxToUsd: parsed.fxToUsd ?? 1,
        adrRatio: parsed.adrRatio ?? 1,
        facts: parsed.facts,
        annuals: parsed.annuals,
        updatedAt: now,
      },
    });
  return (
    (await getSecSnapshotForUser(db, ticker, userId)) ?? {
      ...parsed,
      ticker,
      fetchedAt: now.toISOString(),
    }
  );
}
