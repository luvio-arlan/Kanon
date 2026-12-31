import { and, asc, eq, gt, isNull, lte } from "drizzle-orm";
import { tickerPricePrefix } from "../../../math/display/price-prefix";
import type { ValuationBand } from "../../../schemas/v7-research-os";
import type { KanonDb } from "../../bootstrap";
import { alertRulesTable, forecastsTable, thesesTable } from "../../schema";
import { evalDisciplineRule, isDisciplineRuleKind } from "../discipline/discipline-alert-eval";
import type { DisciplineTickCache } from "../discipline/discipline-tick-context";
import { assertThesisAccess } from "../thesis/thesis-access";
import { getLatestPriceBar } from "../warehouse/price-bars-store";
import { getSecurityByTicker, type SecurityRecord } from "../warehouse/securities-and-fx-store";
import { evalForm8kRule, loadPeBandForSecurity } from "./alert-form8k-eval";
import { createInboxItem } from "./inbox-and-forecasts-store";

export interface EvalTickCache {
  securityByTicker: Map<string, SecurityRecord | null>;
  barsByTicker: Map<string, Awaited<ReturnType<typeof getLatestPriceBar>>>;
  bandByTicker: Map<string, ValuationBand | null>;
  thesisById: Map<string, typeof thesesTable.$inferSelect | null>;
  discipline: DisciplineTickCache;
}

async function updateRuleState(
  db: KanonDb,
  ruleId: string,
  userId: string,
  state: "inside" | "breach",
  triggeredNow?: Date,
) {
  await db
    .update(alertRulesTable)
    .set({
      lastState: state,
      ...(triggeredNow ? { lastTriggeredAt: triggeredNow } : {}),
    })
    .where(and(eq(alertRulesTable.id, ruleId), eq(alertRulesTable.userId, userId)));
}

async function resolveSecurityCached(db: KanonDb, ticker: string, cache: EvalTickCache) {
  const key = ticker.trim().toUpperCase();
  if (cache.securityByTicker.has(key)) return cache.securityByTicker.get(key) ?? null;
  const sec = await getSecurityByTicker(db, key);
  cache.securityByTicker.set(key, sec);
  return sec;
}

async function resolveLatestPrice(
  db: KanonDb,
  thesis: { ticker: string; currentPrice: number },
  cache: EvalTickCache,
) {
  const key = thesis.ticker.trim().toUpperCase();
  if (!cache.barsByTicker.has(key)) {
    const sec = await resolveSecurityCached(db, key, cache);
    cache.barsByTicker.set(key, sec ? await getLatestPriceBar(db, sec.id) : null);
  }
  const bar = cache.barsByTicker.get(key);
  if (bar && bar.close > 0) {
    return { price: bar.close, basis: `${bar.barDate} 收盘价（${bar.source}）` };
  }
  return { price: thesis.currentPrice, basis: "暂无可用日线，档案参考价" };
}

async function evalPriceHurdleRule(
  db: KanonDb,
  rule: typeof alertRulesTable.$inferSelect,
  thesis: typeof thesesTable.$inferSelect,
  day: string,
  now: Date,
  cache: EvalTickCache,
): Promise<boolean> {
  const target = Number(rule.configJson.targetPrice);
  if (!Number.isFinite(target) || target <= 0) return false;
  const direction = rule.configJson.direction === "above" ? "above" : "below";
  const cur = tickerPricePrefix(thesis.ticker);
  const { price, basis } = await resolveLatestPrice(db, thesis, cache);
  const hit = direction === "above" ? price >= target : price <= target;
  if (!hit) {
    if (rule.lastState !== "inside") await updateRuleState(db, rule.id, rule.userId, "inside");
    return false;
  }
  if (rule.lastState === "breach") return false;
  await createInboxItem(db, {
    userId: rule.userId,
    thesisId: thesis.id,
    kind: "price_hurdle",
    severity: "warn",
    title: `${thesis.ticker} 触发价格阈值 (${cur}${price.toFixed(2)})`,
    body: `${basis}已${direction === "above" ? "高于" : "触及/低于"}预设阈值 ${cur}${target.toFixed(2)}。`,
    sourceUrl: `alert:${rule.id}:${day}`,
  });
  await updateRuleState(db, rule.id, rule.userId, "breach", now);
  return true;
}

async function loadPeBandCached(
  db: KanonDb,
  ticker: string,
  day: string,
  fallbackPrice: number | null,
  cache: EvalTickCache,
) {
  const key = `${ticker.trim().toUpperCase()}:${fallbackPrice ?? "none"}`;
  if (cache.bandByTicker.has(key)) return cache.bandByTicker.get(key) ?? null;
  const sec = await resolveSecurityCached(db, ticker, cache);
  const band = sec ? await loadPeBandForSecurity(db, sec.id, day, fallbackPrice) : null;
  cache.bandByTicker.set(key, band);
  return band;
}

async function evalPeBandBreachRule(
  db: KanonDb,
  rule: typeof alertRulesTable.$inferSelect,
  thesis: typeof thesesTable.$inferSelect,
  day: string,
  now: Date,
  cache: EvalTickCache,
): Promise<boolean> {
  const band = await loadPeBandCached(db, thesis.ticker, day, thesis.currentPrice, cache);
  if (!band || band.current === null || band.p10 === null || band.p90 === null) return false;
  const breached = band.current <= band.p10 || band.current >= band.p90;
  if (!breached) {
    if (rule.lastState !== "inside") await updateRuleState(db, rule.id, rule.userId, "inside");
    return false;
  }
  if (rule.lastState === "breach") return false;
  const label = band.current <= band.p10 ? "低于历史 P10" : "高于历史 P90";
  await createInboxItem(db, {
    userId: rule.userId,
    thesisId: thesis.id,
    kind: "pe_band_breach",
    severity: "info",
    title: `${thesis.ticker} 估值分位越界（${band.current}×，${label}）`,
    body: `当前 P/E ${band.current}×，历史区间 P10 ${band.p10}× / P50 ${band.p50}× / P90 ${band.p90}×。`,
    sourceUrl: `alert:${rule.id}:${day}`,
  });
  await updateRuleState(db, rule.id, rule.userId, "breach", now);
  return true;
}

async function evalForecastDueRule(
  db: KanonDb,
  rule: typeof alertRulesTable.$inferSelect,
  day: string,
  now: Date,
): Promise<boolean> {
  const conds = [
    eq(forecastsTable.userId, rule.userId),
    isNull(forecastsTable.resolvedAt),
    lte(forecastsTable.resolveBy, day),
  ];
  if (rule.thesisId) conds.push(eq(forecastsTable.thesisId, rule.thesisId));
  const due = await db
    .select()
    .from(forecastsTable)
    .where(and(...conds))
    .limit(5);
  if (due.length === 0) return false;
  for (const fc of due) {
    await createInboxItem(db, {
      userId: rule.userId,
      thesisId: fc.thesisId,
      kind: "forecast_due",
      severity: "warn",
      title: `预测已到期待结算：${fc.question.slice(0, 48)}`,
      body: `到期日 ${fc.resolveBy}，请前往 Step 5 结算结果并更新 Brier 校准分。`,
      sourceUrl: `alert:${rule.id}:${fc.id}`,
    });
  }
  await updateRuleState(db, rule.id, rule.userId, "breach", now);
  return true;
}

async function loadThesisCached(db: KanonDb, thesisId: string, cache: EvalTickCache) {
  if (cache.thesisById.has(thesisId)) return cache.thesisById.get(thesisId) ?? null;
  const [thesis] = await db.select().from(thesesTable).where(eq(thesesTable.id, thesisId)).limit(1);
  cache.thesisById.set(thesisId, thesis ?? null);
  return thesis ?? null;
}

export async function evaluateSingleRule(
  db: KanonDb,
  rule: typeof alertRulesTable.$inferSelect,
  day: string,
  now: Date,
  cache: EvalTickCache,
): Promise<boolean> {
  if (rule.kind === "forecast_due") return evalForecastDueRule(db, rule, day, now);
  if (isDisciplineRuleKind(rule.kind)) {
    return evalDisciplineRule(db, rule, day, now, {
      cache: cache.discipline,
      resolvePrice: async (thesis) => (await resolveLatestPrice(db, thesis, cache)).price,
    });
  }
  if (!rule.thesisId) return false;
  if (!(await assertThesisAccess(db, rule.thesisId, rule.userId, "read"))) return false;
  const thesis = await loadThesisCached(db, rule.thesisId, cache);
  if (!thesis) return false;
  if (rule.kind === "price_hurdle") return evalPriceHurdleRule(db, rule, thesis, day, now, cache);
  if (rule.kind === "pe_band_breach")
    return evalPeBandBreachRule(db, rule, thesis, day, now, cache);
  if (rule.kind === "form8k_redflag") {
    return evalForm8kRule(db, rule, thesis, now, () =>
      updateRuleState(db, rule.id, rule.userId, "breach", now),
    );
  }
  return false;
}

export const ALERT_RULE_PAGE_SIZE = 100;

export function fetchAlertRuleBatch(db: KanonDb, afterRuleId: string | null, userId?: string) {
  const conds = [eq(alertRulesTable.enabled, true)];
  if (afterRuleId) conds.push(gt(alertRulesTable.id, afterRuleId));
  if (userId) conds.push(eq(alertRulesTable.userId, userId));
  return db
    .select()
    .from(alertRulesTable)
    .where(and(...conds))
    .orderBy(asc(alertRulesTable.id))
    .limit(ALERT_RULE_PAGE_SIZE);
}
