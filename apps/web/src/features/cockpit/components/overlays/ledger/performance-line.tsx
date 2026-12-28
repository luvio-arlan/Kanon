"use client";

import type { NavPoint, PortfolioPerformanceResponse } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Badge, cn, formatMoney } from "@kanon/ui";

function buildPolylinePoints(
  values: ReadonlyArray<number | null>,
  minY: number,
  spanY: number,
): string {
  const w = 320;
  const h = 84;
  const n = Math.max(2, values.length);
  const pts: string[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    const x = (i / (n - 1)) * w;
    const y = h - 6 - ((v - minY) / spanY) * (h - 12);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

function computeSparklineLines(series: readonly NavPoint[]) {
  if (series.length < 2) return null;
  const twrVals = series.map((p) => p.twrCumPct);
  const spyVals = series.map((p) => p.spyTrCumPct);
  const allNums = [...twrVals, ...spyVals].filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (allNums.length < 2) return null;
  const minY = Math.min(0, ...allNums);
  const spanY = Math.max(1, Math.max(0, ...allNums) - minY);
  return {
    twrLine: buildPolylinePoints(twrVals, minY, spanY),
    spyLine: buildPolylinePoints(spyVals, minY, spanY),
    zeroY: 84 - 6 - ((0 - minY) / spanY) * 72,
  };
}

function NavSvgSparkline({ series }: { series: readonly NavPoint[] }) {
  const geom = computeSparklineLines(series);
  if (!geom) return null;
  return (
    <svg
      viewBox="0 0 320 84"
      className="h-20 w-full overflow-visible"
      role="img"
      aria-label="净值与基准曲线"
    >
      <line
        x1="0"
        y1={geom.zeroY}
        x2="320"
        y2={geom.zeroY}
        className="stroke-hairline"
        strokeWidth="1"
        strokeDasharray="2 3"
      />
      {geom.spyLine ? (
        <polyline
          fill="none"
          className="stroke-ink-muted/60"
          strokeWidth="1.2"
          strokeDasharray="3 2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={geom.spyLine}
        />
      ) : null}
      {geom.twrLine ? (
        <polyline
          fill="none"
          className="stroke-ink-primary"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={geom.twrLine}
        />
      ) : null}
    </svg>
  );
}

function fmtSignedPct(v: number | null): string {
  if (v === null) return "—";
  return `${v >= 0 ? "+" : ""}${formatPct(v, 2)}`;
}

function resolveTwrTone(twrPct: number | null | undefined): string {
  if (twrPct === null || twrPct === undefined) return "text-ink-muted";
  return twrPct >= 0 ? "text-status-pass" : "text-status-fail";
}

function UnrecordedDividendAlert({
  items,
  currency,
}: {
  items: PortfolioPerformanceResponse["unrecordedDividends"];
  currency: string;
}) {
  const first = items[0];
  if (!first) return null;
  return (
    <div className="rounded-control border border-status-warn/25 bg-status-warn-soft/45 px-3 py-2 font-figure text-xs text-status-warn tabular-nums">
      发现 {items.length} 笔未入账除息分红（最近：{first.ticker} {first.exDate} 约{" "}
      {formatMoney(first.estimatedTotal, currency)}）。
    </div>
  );
}

const BASIS_BADGE_LABELS: Record<string, string> = {
  cost_fallback: "成本估值",
  partial_bars: "部分行情",
  rebase_pending: "待重基",
  fx_stale: "汇率缺失",
};

const COST_ONLY_HINT = "缺少日频行情，持仓按成本估值，收益与回撤暂不计算";

function fmtDrawdownPct(v: number | null): string {
  return v === null ? "—" : `${formatPct(v, 2)}`;
}

function PerformanceMetricsRow({
  perf,
  costOnly,
}: {
  perf: PortfolioPerformanceResponse | null;
  costOnly: boolean;
}) {
  const twr = costOnly ? null : (perf?.twrPct ?? null);
  const metrics = [
    { label: "时间加权收益", value: fmtSignedPct(twr), tone: resolveTwrTone(twr) },
    { label: "SPY 含息", value: fmtSignedPct(perf?.spyTrPct ?? null), tone: "text-ink-primary" },
    {
      label: "最大回撤",
      value: fmtDrawdownPct(costOnly ? null : (perf?.maxDrawdownPct ?? null)),
      tone: "text-ink-primary",
    },
  ];
  return (
    <div className="space-y-3 border-t border-hairline pt-4">
      <dl className="grid grid-cols-[auto_auto_auto] justify-between gap-4 whitespace-nowrap">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <dt className="text-xs text-ink-muted">{metric.label}</dt>
            <dd className={cn("mt-1 font-figure text-base font-medium tabular-nums", metric.tone)}>
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
      {perf?.fxContributionPct ? (
        <p className="font-figure text-xs text-ink-secondary tabular-nums">
          本地 {fmtSignedPct(perf.localContributionPct)} · 汇率{" "}
          {fmtSignedPct(perf.fxContributionPct)}
        </p>
      ) : null}
      {costOnly ? <p className="text-xs text-ink-muted">{COST_ONLY_HINT}</p> : null}
    </div>
  );
}

export function LedgerPerformanceLine({
  perf,
  accountName,
  cashBalance,
  baseCurrency = "USD",
}: {
  perf: PortfolioPerformanceResponse | null;
  accountName: string;
  cashBalance: number;
  baseCurrency?: string;
}) {
  const nav = perf?.totalNav ?? cashBalance;
  const series = perf?.series ?? [];
  const costOnly = perf?.basis === "cost_fallback";
  const basisLabel = perf?.basis ? (BASIS_BADGE_LABELS[perf.basis] ?? null) : null;
  return (
    <section
      aria-label="账户净值"
      className="space-y-4 rounded-panel border border-hairline bg-surface p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span>{costOnly ? "净值（按成本）" : "净值"}</span>
            {basisLabel && !costOnly ? <Badge variant="titanium">{basisLabel}</Badge> : null}
          </div>
          <div className="mt-1.5 font-figure text-3xl font-medium tracking-[-0.04em] text-ink-primary tabular-nums">
            {formatMoney(nav, baseCurrency, { maximumFractionDigits: 0 })}
          </div>
        </div>
        <div className="text-right text-xs">
          <div className="font-medium text-ink-primary">{accountName}</div>
          <div className="mt-1.5 font-figure text-ink-muted tabular-nums">
            现金 {formatMoney(cashBalance, baseCurrency, { maximumFractionDigits: 0 })}
          </div>
        </div>
      </div>
      {series.length >= 2 && !costOnly ? <NavSvgSparkline series={series} /> : null}
      <PerformanceMetricsRow perf={perf} costOnly={costOnly} />
      <UnrecordedDividendAlert items={perf?.unrecordedDividends ?? []} currency={baseCurrency} />
    </section>
  );
}
