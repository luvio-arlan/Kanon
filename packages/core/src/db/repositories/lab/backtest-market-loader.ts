import type { BacktestConfig } from "../../../contracts/lab";
import type { BacktestMarketData, PitFundamentalSnapshot } from "../../../math/backtest";
import type { KanonDb } from "../../bootstrap";
import { listPitFactHistory } from "../warehouse/facts-pit-store";
import type { PitFinancialFact } from "../warehouse/facts-pit-types";
import { listCorporateActions, listPriceBars } from "../warehouse/price-bars-store";
import { getSecurityByTicker } from "../warehouse/securities-and-fx-store";
import { resolvePitEpsAtDate, type SplitEventRef } from "../warehouse/valuation-bands-store";

export interface LoadedBacktestMarket {
  market: BacktestMarketData;
  /** Distinct `price_bars_daily.source` values backing the window, e.g. "yahoo". */
  priceSource: string;
}

const FCF_CONCEPTS = ["operating_cash_flow", "capex", "diluted_shares"] as const;

/** Latest annual fact per concept visible on `asOf` (filed on or before it). */
function latestAnnual(facts: readonly PitFinancialFact[], asOf: string): PitFinancialFact | null {
  let best: PitFinancialFact | null = null;
  for (const f of facts) {
    if (f.duration !== "annual" || f.filedAt > asOf) continue;
    if (
      !best ||
      f.periodEnd > best.periodEnd ||
      (f.periodEnd === best.periodEnd && f.filedAt > best.filedAt)
    ) {
      best = f;
    }
  }
  return best;
}

function splitFactorAfter(filedAt: string, splits: readonly SplitEventRef[]): number {
  return splits.reduce(
    (acc, sp) => (sp.ratio > 0 && sp.exDate > filedAt ? acc * sp.ratio : acc),
    1,
  );
}

/** FY free cash flow per share (OCF − capex) / diluted shares, on today's split basis. */
function fcfPerShareAsOf(
  byConcept: Record<(typeof FCF_CONCEPTS)[number], PitFinancialFact[]>,
  asOf: string,
  splits: readonly SplitEventRef[],
): number | null {
  const ocf = latestAnnual(byConcept.operating_cash_flow, asOf);
  const capex = latestAnnual(byConcept.capex, asOf);
  const shares = latestAnnual(byConcept.diluted_shares, asOf);
  if (!ocf || !shares || shares.value <= 0) return null;
  const capexValue = capex && capex.periodEnd === ocf.periodEnd ? Math.abs(capex.value) : 0;
  return (ocf.value - capexValue) / (shares.value * splitFactorAfter(shares.filedAt, splits));
}

/**
 * One snapshot per filing date: TTM EPS (falls back to FY) and FY FCF per share exactly as they
 * were known on that date. The engine reveals each snapshot only strictly after `filedAt`.
 */
async function loadPitFundamentals(
  db: KanonDb,
  securityId: string,
  splits: readonly SplitEventRef[],
): Promise<PitFundamentalSnapshot[]> {
  const [eps, ...fcfFacts] = await Promise.all([
    listPitFactHistory(db, { securityId, concept: "diluted_eps" }),
    ...FCF_CONCEPTS.map((concept) => listPitFactHistory(db, { securityId, concept })),
  ]);
  const byConcept = Object.fromEntries(
    FCF_CONCEPTS.map((c, i) => [c, fcfFacts[i] ?? []]),
  ) as Record<(typeof FCF_CONCEPTS)[number], PitFinancialFact[]>;
  const filingDates = [...new Set([eps, ...fcfFacts].flat().map((f) => f.filedAt))].sort();
  return filingDates.map((filedAt) => ({
    filedAt,
    epsTtm: resolvePitEpsAtDate(filedAt, eps ?? [], splits)?.eps ?? null,
    fcfPerShare: fcfPerShareAsOf(byConcept, filedAt, splits),
  }));
}

/**
 * Warehouse prices are split-adjusted (Yahoo / Polygon `adjusted=true`) with split-adjusted
 * dividends, so the engine gets `splits: []` and per-share fundamentals on the same basis.
 */
export async function loadBacktestMarket(
  db: KanonDb,
  config: Pick<BacktestConfig, "ticker" | "startDate" | "endDate">,
  options: { withFundamentals: boolean },
): Promise<LoadedBacktestMarket | null> {
  const security = await getSecurityByTicker(db, config.ticker);
  if (!security) return null;
  const [bars, actions] = await Promise.all([
    listPriceBars(db, security.id, { fromDate: config.startDate, toDate: config.endDate }),
    listCorporateActions(db, security.id),
  ]);
  const splits = actions.flatMap((a) =>
    a.kind === "split" && typeof a.ratio === "number" && a.ratio > 0
      ? [{ exDate: a.exDate, ratio: a.ratio }]
      : [],
  );
  const dividends = actions.flatMap((a) =>
    a.kind === "dividend" && typeof a.amount === "number" && a.amount > 0
      ? [{ exDate: a.exDate, amount: a.amount }]
      : [],
  );
  const fundamentals = options.withFundamentals
    ? await loadPitFundamentals(db, security.id, splits)
    : [];
  return {
    market: {
      bars: bars.map((b) => ({ date: b.barDate, close: b.close })),
      splits: [],
      dividends,
      fundamentals,
    },
    priceSource: [...new Set(bars.map((b) => b.source))].sort().join("+") || "none",
  };
}
