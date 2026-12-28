"use client";

import type { BacktestRun } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Card, EquityCurveChart, formatMoney, StatCard } from "@kanon/ui";

type Metrics = BacktestRun["result"]["metrics"];

const pct = (v: number | null) => (v === null ? "—" : `${formatPct(v)}`);
const ratio = (v: number | null) => (v === null ? "—" : v.toFixed(2));
const usd = (v: number) => formatMoney(v, "USD", { maximumFractionDigits: 0 });

function MetricsStrip({ metrics, benchmark }: { metrics: Metrics; benchmark: Metrics }) {
  const items = [
    { label: "CAGR", value: pct(metrics.cagrPct), caption: `持有 ${pct(benchmark.cagrPct)}` },
    {
      label: "最大回撤",
      value: pct(metrics.maxDrawdownPct),
      caption: `持有 ${pct(benchmark.maxDrawdownPct)}`,
    },
    {
      label: "波动率",
      value: pct(metrics.volatilityPct),
      caption: `持有 ${pct(benchmark.volatilityPct)}`,
    },
    { label: "Sharpe", value: ratio(metrics.sharpe), caption: `持有 ${ratio(benchmark.sharpe)}` },
    {
      label: "Sortino",
      value: ratio(metrics.sortino),
      caption: `持有 ${ratio(benchmark.sortino)}`,
    },
    { label: "年换手", value: pct(metrics.turnoverPct), caption: `${metrics.years.toFixed(1)} 年` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {items.map((m) => (
        <StatCard
          key={m.label}
          size="compact"
          label={m.label}
          value={m.value}
          caption={m.caption}
        />
      ))}
    </div>
  );
}

function CostRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className="font-figure tabular-nums text-ink-primary">{value}</span>
    </div>
  );
}

function CostBreakdown({ run }: { run: BacktestRun }) {
  const t = run.result.totals;
  return (
    <Card className="p-5">
      <h3 className="pb-2 text-reading font-semibold text-ink-primary">成本拆解</h3>
      <div className="divide-y divide-hairline">
        <CostRow label="佣金" value={usd(t.commission)} />
        <CostRow label="滑点" value={usd(t.slippage)} />
        <CostRow label="分红" value={usd(t.dividends)} />
        <CostRow label="追加投入" value={usd(t.contributions)} />
        <CostRow label="成交笔数" value={String(t.trades)} />
        <CostRow label="期末净值" value={usd(run.result.metrics.finalNav)} />
      </div>
      <p className="pt-3 font-figure text-xs tabular-nums text-ink-muted">
        {run.result.coverage.firstDate} → {run.result.coverage.lastDate} ·{" "}
        {run.result.coverage.bars} 日 · {run.priceSource}
      </p>
    </Card>
  );
}

export function LabResults({ run }: { run: BacktestRun }) {
  return (
    <div className="space-y-4">
      <MetricsStrip metrics={run.result.metrics} benchmark={run.result.benchmark} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="p-5">
          <h3 className="pb-3 text-reading font-semibold text-ink-primary">净值曲线</h3>
          <EquityCurveChart
            data={run.result.curve}
            seriesLabel={run.config.ticker}
            benchmarkLabel="买入持有"
          />
        </Card>
        <CostBreakdown run={run} />
      </div>
    </div>
  );
}
