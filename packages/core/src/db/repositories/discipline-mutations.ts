import crypto from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { tickerPricePrefix } from "../../math/display/price-prefix";
import {
  type CreateDisciplineEntryInput,
  CreateDisciplineEntrySchema,
  type GlossaryTerm,
  type SecSnapshot,
  SecSnapshotSchema,
  type ThesisDetail,
} from "../../schemas/research";
import { type KanonDb, runInTransaction } from "../client";
import {
  disciplineEntriesTable,
  glossaryTermsTable,
  secFilingsCacheTable,
  thesesTable,
} from "../schema";
import { recordThesisRevision } from "./revision-queries";
import { assertThesisAccess, buildThesisDeleteAccessWhere } from "./thesis/thesis-access";
import { getThesisById } from "./thesis-queries";

const ACTION_CN: Record<CreateDisciplineEntryInput["action"], string> = {
  buy: "首次建仓",
  add: "分批加仓",
  hold: "耐心持有",
  trim: "纪律减仓",
  pass: "放弃观望",
};

function computeBuySync(existing: ThesisDetail, delta: number, priceAnchor: number) {
  const curW = Math.max(0, existing.currentWeightPct);
  const addW = Math.abs(delta);
  const nextW = Math.min(100, Math.round((curW + addW) * 10) / 10);
  const hasCurCost = curW > 0 && existing.avgCostBasis && existing.avgCostBasis > 0;
  const nextCost = hasCurCost
    ? Math.round(((curW * (existing.avgCostBasis ?? 0) + addW * priceAnchor) / nextW) * 100) / 100
    : priceAnchor;
  const needsPromotion =
    existing.portfolioRole === "watchlist" || existing.portfolioRole === "exited";
  const portfolioRole = needsPromotion
    ? nextW >= 8
      ? ("core" as const)
      : ("starter" as const)
    : existing.portfolioRole;
  return { currentWeightPct: nextW, avgCostBasis: nextCost, portfolioRole };
}

function computeSyncedPosition(
  existing: ThesisDetail,
  parsed: ReturnType<typeof CreateDisciplineEntrySchema.parse>,
) {
  const delta = parsed.weightDeltaPct;
  if (parsed.syncPosition === false || delta == null || delta === 0) return null;
  if (parsed.action === "buy" || parsed.action === "add") {
    return computeBuySync(existing, delta, parsed.priceAnchor);
  }
  if (parsed.action !== "trim") return null;
  const nextW = Math.max(
    0,
    Math.round((Math.max(0, existing.currentWeightPct) - Math.abs(delta)) * 10) / 10,
  );
  return {
    currentWeightPct: nextW,
    avgCostBasis: nextW === 0 ? null : existing.avgCostBasis,
    portfolioRole: nextW === 0 ? ("exited" as const) : existing.portfolioRole,
  };
}

export async function addDisciplineEntry(
  db: KanonDb,
  thesisId: string,
  rawInput: CreateDisciplineEntryInput,
  userId?: string,
): Promise<ThesisDetail | null> {
  const parsed = CreateDisciplineEntrySchema.parse(rawInput);
  return runInTransaction(db, async (tx) => {
    if (userId && !(await assertThesisAccess(tx, thesisId, userId, "write"))) {
      return null;
    }
    const existing = await getThesisById(tx, thesisId);
    if (!existing) return null;

    await tx.insert(disciplineEntriesTable).values({
      id: `disc-${crypto.randomUUID().slice(0, 8)}`,
      thesisId,
      action: parsed.action,
      noLeverageConfirmed: parsed.noLeverageConfirmed,
      positionCapConfirmed: parsed.positionCapConfirmed,
      exitRule: parsed.exitRule,
      emotion: parsed.emotion,
      priceAnchor: parsed.priceAnchor,
      weightDeltaPct: parsed.weightDeltaPct ?? null,
      benchmarkPrice: parsed.benchmarkPrice ?? null,
      note: parsed.note,
    });
    const syncedPos = computeSyncedPosition(existing, parsed);
    await tx
      .update(thesesTable)
      .set({
        ...(syncedPos ?? {}),
        lastReviewedLabel: "刚刚复盘 · 纪律检查单",
        updatedAt: new Date(),
      })
      .where(eq(thesesTable.id, thesisId));

    const updated = await getThesisById(tx, thesisId, userId);
    if (updated) {
      await recordThesisRevision(
        tx,
        updated,
        "discipline",
        `签署「${ACTION_CN[parsed.action]}」零杠杆纪律卡（参考价 ${tickerPricePrefix(updated.ticker)}${parsed.priceAnchor.toFixed(2)}）`,
      );
    }
    return updated;
  });
}

export async function deleteThesis(
  db: KanonDb,
  thesisId: string,
  userId?: string,
): Promise<boolean> {
  const accessWhere = userId ? buildThesisDeleteAccessWhere(db, userId) : undefined;
  const deleted = await db
    .delete(thesesTable)
    .where(
      accessWhere ? and(eq(thesesTable.id, thesisId), accessWhere) : eq(thesesTable.id, thesisId),
    )
    .returning();
  return deleted.length > 0;
}

function mergeSecFinancialPayload(parsed: SecSnapshot, existing: SecSnapshot | null) {
  return {
    reportingCurrency: parsed.reportingCurrency ?? "USD",
    fxToUsd: parsed.fxToUsd ?? 1,
    adrRatio: parsed.adrRatio ?? 1,
    facts: parsed.facts.length > 0 ? parsed.facts : (existing?.facts ?? []),
    annuals: parsed.annuals.length > 0 ? parsed.annuals : (existing?.annuals ?? []),
    quarterlies: parsed.quarterlies.length > 0 ? parsed.quarterlies : (existing?.quarterlies ?? []),
    insiderSummary: parsed.insiderSummary ?? null,
  };
}

export async function upsertSecSnapshot(
  db: KanonDb,
  rawSnapshot: SecSnapshot,
): Promise<SecSnapshot> {
  const parsed = SecSnapshotSchema.parse(rawSnapshot);
  const ticker = parsed.ticker.toUpperCase();
  const existing = parsed.annuals.length === 0 ? await getSecSnapshot(db, ticker) : null;
  const merged = mergeSecFinancialPayload(parsed, existing);
  const fetchedAt = new Date(parsed.fetchedAt);
  const rowPayload = {
    cik: parsed.cik,
    entityName: parsed.entityName,
    source: parsed.source,
    filings: parsed.filings,
    ...merged,
    fetchedAt,
  };
  await db
    .insert(secFilingsCacheTable)
    .values({ ticker, ...rowPayload })
    .onConflictDoUpdate({ target: secFilingsCacheTable.ticker, set: rowPayload });
  return { ...parsed, ticker, ...merged };
}

const GLOSSARY_CACHE_TTL_MS = 5 * 60 * 1000;
let glossaryCache: { terms: GlossaryTerm[]; expiresAt: number } | null = null;

export async function listGlossaryTerms(db: KanonDb): Promise<GlossaryTerm[]> {
  const now = Date.now();
  if (glossaryCache && glossaryCache.expiresAt > now) {
    return [...glossaryCache.terms];
  }
  const rows = await db.select().from(glossaryTermsTable).orderBy(asc(glossaryTermsTable.term));
  if (rows.length > 0) {
    glossaryCache = { terms: rows, expiresAt: now + GLOSSARY_CACHE_TTL_MS };
  }
  return [...rows];
}

export async function getSecSnapshot(db: KanonDb, ticker: string): Promise<SecSnapshot | null> {
  const normalized = ticker.trim().toUpperCase();
  const [row] = await db
    .select()
    .from(secFilingsCacheTable)
    .where(eq(secFilingsCacheTable.ticker, normalized));
  if (!row) return null;
  return {
    ticker: row.ticker,
    cik: row.cik,
    entityName: row.entityName,
    source: row.source,
    reportingCurrency: row.reportingCurrency ?? "USD",
    fxToUsd: row.fxToUsd ?? 1,
    adrRatio: row.adrRatio ?? 1,
    fetchedAt: row.fetchedAt.toISOString(),
    filings: row.filings,
    facts: row.facts,
    annuals: row.annuals ?? [],
    quarterlies: row.quarterlies ?? [],
    insiderSummary: row.insiderSummary ?? null,
  };
}
