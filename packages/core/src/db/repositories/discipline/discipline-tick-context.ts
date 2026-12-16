import { inArray, sql } from "drizzle-orm";
import { computeLedgerPortfolioWeights } from "../../../math/risk/ledger-weights";
import {
  normalizeCanonicalTicker,
  type SecSnapshot,
  type ThesisDetail,
} from "../../../schemas/research";
import type { KanonDb } from "../../bootstrap";
import { quarterlyReviewsTable } from "../../schema";
import { loadPortfolioAnalyticsContext } from "../portfolio/analytics-context-store";
import { listQuarterlyReviews } from "../review-and-agent-store";
import { getSecSnapshotForUser } from "../sec/user-sec-overrides-store";
import { assertThesisAccess } from "../thesis/thesis-access";
import { getThesisById, listTheses } from "../thesis-queries";

interface UserWeights {
  byTicker: ReadonlyMap<string, number>;
  unpriced: ReadonlySet<string>;
}

export interface DisciplineTickCache {
  thesesByUser: Map<string, ThesisDetail[]>;
  weightsByUser: Map<string, UserWeights | null>;
  secByUserTicker: Map<string, SecSnapshot | null>;
  lastReviewDateByThesisId: Map<string, string | null>;
}

export function createDisciplineTickCache(): DisciplineTickCache {
  return {
    thesesByUser: new Map(),
    weightsByUser: new Map(),
    secByUserTicker: new Map(),
    lastReviewDateByThesisId: new Map(),
  };
}

export async function resolveRuleTheses(
  db: KanonDb,
  rule: { userId: string; thesisId: string | null },
  cache: DisciplineTickCache,
): Promise<ThesisDetail[]> {
  if (rule.thesisId) {
    if (!(await assertThesisAccess(db, rule.thesisId, rule.userId, "read"))) return [];
    const thesis = await getThesisById(db, rule.thesisId, rule.userId);
    return thesis ? [thesis] : [];
  }
  const cached = cache.thesesByUser.get(rule.userId);
  if (cached) return cached;
  const active = (await listTheses(db, rule.userId)).filter((t) => t.status === "active");
  cache.thesesByUser.set(rule.userId, active);
  return active;
}

export async function loadSecForUser(
  db: KanonDb,
  userId: string,
  ticker: string,
  cache: DisciplineTickCache,
): Promise<SecSnapshot | null> {
  const key = `${userId}:${ticker.trim().toUpperCase()}`;
  if (cache.secByUserTicker.has(key)) return cache.secByUserTicker.get(key) ?? null;
  const snap = await getSecSnapshotForUser(db, ticker, userId);
  cache.secByUserTicker.set(key, snap);
  return snap;
}

async function computeUserWeights(db: KanonDb, userId: string, day: string) {
  const ctx = await loadPortfolioAnalyticsContext(db, { userId, accountId: null });
  if (ctx.kind !== "ready") return null;
  const weights = computeLedgerPortfolioWeights({
    transactions: ctx.transactions,
    splitsByTicker: ctx.market.splitsByTicker,
    latestCloseByTicker: ctx.market.latestCloseByTicker,
    baseCurrency: ctx.baseCurrency,
    fxRatesByCurrency: ctx.fxRatesByCurrency,
    asOfDate: day,
  });
  if (weights.totalNav <= 0) return null;
  return {
    byTicker: new Map(weights.holdings.map((h) => [h.ticker, h.weightPct])),
    unpriced: new Set(weights.fxMissingTickers),
  };
}

export async function loadPositionWeightPct(
  db: KanonDb,
  params: { userId: string; ticker: string; day: string },
  cache: DisciplineTickCache,
): Promise<number | null> {
  if (!cache.weightsByUser.has(params.userId)) {
    cache.weightsByUser.set(params.userId, await computeUserWeights(db, params.userId, params.day));
  }
  const weights = cache.weightsByUser.get(params.userId);
  if (!weights) return null;
  const ticker = normalizeCanonicalTicker(params.ticker);
  if (weights.unpriced.has(ticker)) return null;
  return weights.byTicker.get(ticker) ?? 0;
}

export async function preloadLastReviewDates(
  db: KanonDb,
  thesisIds: readonly string[],
  cache: DisciplineTickCache,
): Promise<void> {
  const missing = [...new Set(thesisIds)].filter((id) => !cache.lastReviewDateByThesisId.has(id));
  if (missing.length === 0) return;
  const rows = await db
    .select({
      thesisId: quarterlyReviewsTable.thesisId,
      latest: sql<string | null>`MAX(${quarterlyReviewsTable.createdAt})::text`,
    })
    .from(quarterlyReviewsTable)
    .where(inArray(quarterlyReviewsTable.thesisId, missing))
    .groupBy(quarterlyReviewsTable.thesisId);
  const byId = new Map(rows.map((r) => [r.thesisId, r.latest ? r.latest.slice(0, 10) : null]));
  for (const id of missing) {
    cache.lastReviewDateByThesisId.set(id, byId.get(id) ?? null);
  }
}

export async function loadLastReviewDate(
  db: KanonDb,
  thesisId: string,
  cache?: DisciplineTickCache,
): Promise<string | null> {
  if (cache?.lastReviewDateByThesisId.has(thesisId)) {
    return cache.lastReviewDateByThesisId.get(thesisId) ?? null;
  }
  const [latest] = await listQuarterlyReviews(db, thesisId);
  const date = latest ? latest.createdAt.slice(0, 10) : null;
  cache?.lastReviewDateByThesisId.set(thesisId, date);
  return date;
}
