import type {
  RebalancePreviewRequestSchema,
  RebalancePreviewResponseSchema,
} from "../../contracts/analytics/rebalance-contracts";
import { type CurrencyCode, inferCurrencyFromTicker } from "../../contracts/intel/primitives";
import { roundTo } from "../valuation-scenarios";
import { decomposePortfolioRisk } from "./risk-decomposition";

type Response = ReturnType<typeof RebalancePreviewResponseSchema.parse>;
type Row = Response["singleName"]["rows"][number];
type Input = {
  basis: Response["basis"];
  accountId: string | null;
  baseCurrency: CurrencyCode;
  totalNav: number;
  cashWeightPct: number;
  cashBalance: number;
  holdings: Array<{
    ticker: string;
    weightPct: number;
    sectorTag: string;
    tradeCurrency: CurrencyCode;
  }>;
  trades: ReturnType<typeof RebalancePreviewRequestSchema.parse>["trades"];
  navCoveragePct: number;
  covariance: number[][] | null;
  covarianceTickers: string[];
};
type Weights = Pick<Row, "beforeWeightPct" | "afterWeightPct" | "deltaWeightPct">;
function weights(beforeWeightPct: number, afterWeightPct: number): Weights {
  return { beforeWeightPct, afterWeightPct, deltaWeightPct: afterWeightPct - beforeWeightPct };
}
function grouped<K extends string>(rows: Array<Weights & { key: K }>) {
  const out = new Map<K, Weights>();
  for (const r of rows) {
    const v = out.get(r.key);
    out.set(
      r.key,
      weights(
        (v?.beforeWeightPct ?? 0) + r.beforeWeightPct,
        (v?.afterWeightPct ?? 0) + r.afterWeightPct,
      ),
    );
  }
  return [...out].map(([key, w]) => ({ key, ...w }));
}
function top<T extends Weights>(rows: T[], key: "beforeWeightPct" | "afterWeightPct") {
  return rows.reduce<T | null>((best, r) => (r[key] > (best?.[key] ?? 0) ? r : best), null);
}
function concentrations(rows: Row[]) {
  const before = top(rows, "beforeWeightPct"),
    after = top(rows, "afterWeightPct");
  const hhi = (key: "beforeWeightPct" | "afterWeightPct") =>
    rows.reduce((sum, r) => sum + r[key] ** 2, 0);
  const sectors = grouped(rows.map((r) => ({ ...r, key: r.sectorTag }))).map(({ key, ...v }) => ({
    sectorTag: key,
    ...v,
  }));
  const sb = top(sectors, "beforeWeightPct"),
    sa = top(sectors, "afterWeightPct");
  return {
    singleName: {
      beforeMaxTicker: before?.ticker ?? null,
      beforeMaxWeightPct: before?.beforeWeightPct ?? 0,
      afterMaxTicker: after?.ticker ?? null,
      afterMaxWeightPct: after?.afterWeightPct ?? 0,
      beforeHhi: hhi("beforeWeightPct"),
      afterHhi: hhi("afterWeightPct"),
      rows,
    },
    sectorConcentration: {
      topSectorBefore: sb?.sectorTag ?? null,
      topWeightBeforePct: sb?.beforeWeightPct ?? 0,
      topSectorAfter: sa?.sectorTag ?? null,
      topWeightAfterPct: sa?.afterWeightPct ?? 0,
      rows: sectors,
    },
  };
}
function exposure(rows: Row[], base: CurrencyCode, cash: Weights) {
  const groups = grouped([
    ...rows.map((r) => ({ ...r, key: r.tradeCurrency })),
    { ...cash, key: base },
  ]);
  const nonBase = groups.filter((r) => r.key !== base);
  const before = nonBase.reduce((s, r) => s + r.beforeWeightPct, 0),
    after = nonBase.reduce((s, r) => s + r.afterWeightPct, 0);
  return {
    nonBaseBeforePct: before,
    nonBaseAfterPct: after,
    deltaNonBasePct: after - before,
    rows: groups.map(({ key, ...w }) => ({ currency: key, ...w })),
  };
}
function contributionDelta(
  before: ReturnType<typeof decomposePortfolioRisk>,
  after: ReturnType<typeof decomposePortfolioRisk>,
) {
  return before.contributions.map((b, i) => {
    const a = after.contributions[i];
    if (!a || a.mcrPct === null || b.mcrPct === null || a.pcrPct === null || b.pcrPct === null)
      throw new Error("Incomplete risk decomposition");
    return {
      ticker: b.ticker,
      beforeWeightPct: b.weightPct,
      afterWeightPct: a.weightPct,
      beforeMcrPct: b.mcrPct,
      afterMcrPct: a.mcrPct,
      deltaMcrPct: a.mcrPct - b.mcrPct,
      beforePcrPct: b.pcrPct,
      afterPcrPct: a.pcrPct,
      deltaPcrPct: a.pcrPct - b.pcrPct,
    };
  });
}
function omittedRiskDelta(navCoveragePct: number, reason: string): Response["riskDelta"] {
  return {
    status: "omitted",
    navCoveragePct,
    reason,
    beforeVolPct: null,
    afterVolPct: null,
    deltaVolPct: null,
    rows: [],
  };
}
function riskDelta(p: Input, rows: Row[]): Response["riskDelta"] {
  const tickers = p.covarianceTickers,
    covered = new Set(tickers);
  const equity = rows.reduce((s, r) => s + r.afterWeightPct, 0);
  const included = rows.reduce((s, r) => s + (covered.has(r.ticker) ? r.afterWeightPct : 0), 0);
  const afterCoveragePct = equity > 1e-6 ? roundTo((included / equity) * 100, 2) : 100;
  if (p.navCoveragePct < 60) return omittedRiskDelta(p.navCoveragePct, "调仓前行情覆盖率不足 60%");
  if (!p.covariance) return omittedRiskDelta(p.navCoveragePct, "历史行情或跨币种汇率协方差不足");
  if (afterCoveragePct < 60)
    return omittedRiskDelta(afterCoveragePct, "调仓后权益行情覆盖率不足 60%");
  const navCoveragePct = Math.min(p.navCoveragePct, afterCoveragePct);
  const covariance = p.covariance;
  const decompose = (key: keyof Weights) =>
    decomposePortfolioRisk({
      tickers,
      covariance,
      weights: tickers.map((t) => (rows.find((r) => r.ticker === t)?.[key] ?? 0) / 100),
    });
  const before = decompose("beforeWeightPct"),
    after = decompose("afterWeightPct");
  return {
    status: "ready",
    navCoveragePct,
    reason: null,
    beforeVolPct: before.annualizedVolPct,
    afterVolPct: after.annualizedVolPct,
    deltaVolPct: after.annualizedVolPct - before.annualizedVolPct,
    rows: contributionDelta(before, after),
  };
}
function newHolding(leg: Input["trades"][number]): Row {
  const tradeCurrency = leg.tradeCurrency ?? inferCurrencyFromTicker(leg.ticker);
  if (!tradeCurrency) throw new RangeError(`Trade currency required for ${leg.ticker}`);
  return {
    ticker: leg.ticker,
    tradeCurrency,
    sectorTag: leg.sectorTag ?? "未分类",
    ...weights(0, 0),
  };
}
function legSize(leg: Input["trades"][number], totalNav: number) {
  if (leg.deltaWeightPct !== undefined) return leg.deltaWeightPct;
  if (!totalNav || !leg.amountBase) throw new RangeError("Amount requires a measured NAV");
  return (leg.amountBase / totalNav) * 100;
}
function applyTrades(p: Input) {
  const rows = new Map<string, Row>();
  for (const h of p.holdings) {
    const w = (rows.get(h.ticker)?.beforeWeightPct ?? 0) + h.weightPct;
    rows.set(h.ticker, { ...h, ...weights(w, w) });
  }
  const warnings: string[] = [];
  let shortSellBlocked = false,
    afterPct = p.cashWeightPct,
    zeroLeverageOk = true;
  for (const leg of p.trades) {
    const row = rows.get(leg.ticker) ?? newHolding(leg);
    const size = legSize(leg, p.totalNav);
    if (leg.side === "trim" && size > row.afterWeightPct) {
      shortSellBlocked = true;
      warnings.push(`减仓上限已按现有持仓截断：${leg.ticker}`);
    }
    const change = leg.side === "add" ? size : -Math.min(row.afterWeightPct, size);
    afterPct -= change;
    if (afterPct < -1e-8) {
      zeroLeverageOk = false;
      warnings.push(`现金缓冲不足，触发零杠杆约束：${leg.ticker}`);
    }
    rows.set(leg.ticker, {
      ...row,
      tradeCurrency: row.tradeCurrency,
      ...weights(row.beforeWeightPct, row.afterWeightPct + change),
    });
  }
  return { rows: [...rows.values()], afterPct, shortSellBlocked, zeroLeverageOk, warnings };
}
export function computeRebalancePreview(p: Input): Response {
  const { rows, afterPct, ...flags } = applyTrades(p);
  const cash = weights(p.cashWeightPct, afterPct);
  return {
    persisted: false,
    basis: p.basis,
    accountId: p.accountId,
    baseCurrency: p.baseCurrency,
    totalNav: p.totalNav,
    ...flags,
    cashBuffer: {
      beforePct: p.cashWeightPct,
      afterPct,
      deltaPct: cash.deltaWeightPct,
      beforeAmount: p.cashBalance,
      afterAmount: p.cashBalance + (cash.deltaWeightPct * p.totalNav) / 100,
    },
    ...concentrations(rows),
    fxExposure: exposure(rows, p.baseCurrency, cash),
    riskDelta: riskDelta(p, rows),
  };
}
