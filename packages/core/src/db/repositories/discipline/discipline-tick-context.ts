import { computeLedgerPortfolioWeights } from "../../../math/risk/ledger-weights";
import {
  normalizeCanonicalTicker,
  type SecSnapshot,
  type ThesisDetail,
} from "../../../schemas/research";
import type { KanonDb } from "../../bootstrap";
import { loadPortfolioAnalyticsContext } from "../portfolio/analytics-context-store";
import { listQuarterlyReviews } from "../review-and-agent-store";
import { getSecSnapshotForUser } from "../sec/user-sec-overrides-store";
import { assertThesisAccess } from "../thesis/thesis-access";
import { getThesisById, listTheses } from "../thesis-queries";

/** Ledger NAV weight per canonical ticker; `unpriced` holds tickers that cannot be valued (no FX). */
interface UserWeights {
  byTicker: ReadonlyMap<string, number>;
  unpriced: ReadonlySet<string>;
}

/** Per-tick memo shared by every WP3 rule so each user / ticker is loaded once per tick. */
export interface DisciplineTickCache {
  thesesByUser: Map<string, ThesisDetail[]>;
  weightsByUser: Map<string, UserWeights | null>;
  secByUserTicker: Map<string, SecSnapshot | null>;
}

export function createDisciplineTickCache(): DisciplineTickCache {
  return { thesesByUser: new Map(), weightsByUser: new Map(), secByUserTicker: new Map() };
}

/** A thesis-bound rule targets that thesis; a global rule (thesis_id NULL) targets every active one. */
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

/** Single-name NAV weight in %; 0 when not held, null when unknown (no ledger / no FX) — never guessed. */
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

export async function loadLastReviewDate(db: KanonDb, thesisId: string): Promise<string | null> {
  const [latest] = await listQuarterlyReviews(db, thesisId);
  return latest ? latest.createdAt.slice(0, 10) : null;
}
