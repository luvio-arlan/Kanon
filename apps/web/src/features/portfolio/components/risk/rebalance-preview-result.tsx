"use client";

import { formatPct } from "@kanon/core";
import { Badge, formatMoney } from "@kanon/ui";
import { TickerTag } from "@/shared/components/company/ticker-tag";
import type { RebalancePreviewData } from "../../lib/portfolio-w2-api";

function fmtSignedPct(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatPct(value)}`;
}

function HairlineCell(p: { label: string; primary: string; secondary?: string }) {
  return (
    <div className="min-w-0 px-3 py-2.5">
      <div className="text-xs text-ink-muted">{p.label}</div>
      <div className="mt-1 font-figure text-sm font-semibold text-ink-primary tabular-nums">
        {p.primary}
      </div>
      {p.secondary ? (
        <div className="mt-0.5 font-figure text-xs text-ink-secondary tabular-nums">
          {p.secondary}
        </div>
      ) : null}
    </div>
  );
}

function RebalanceSummaryStrip({ data }: { data: RebalancePreviewData }) {
  const { cashBuffer, singleName, sectorConcentration, fxExposure } = data;
  const cashMoney =
    data.totalNav > 0
      ? `${formatMoney(cashBuffer.beforeAmount, data.baseCurrency)} → ${formatMoney(cashBuffer.afterAmount, data.baseCurrency)}`
      : `变化 ${fmtSignedPct(cashBuffer.deltaPct)}`;
  const topBefore = singleName.beforeMaxTicker
    ? `${singleName.beforeMaxTicker} ${formatPct(singleName.beforeMaxWeightPct)}`
    : "—";
  const topAfter = singleName.afterMaxTicker
    ? `${singleName.afterMaxTicker} ${formatPct(singleName.afterMaxWeightPct)}`
    : "—";
  const secBefore = sectorConcentration.topSectorBefore
    ? `${sectorConcentration.topSectorBefore} ${formatPct(sectorConcentration.topWeightBeforePct)}`
    : "—";
  const secAfter = sectorConcentration.topSectorAfter
    ? `${sectorConcentration.topSectorAfter} ${formatPct(sectorConcentration.topWeightAfterPct)}`
    : "—";

  return (
    <div className="grid grid-cols-1 divide-y divide-hairline border-y border-hairline @md:grid-cols-2 @md:divide-x">
      <HairlineCell
        label="现金缓冲（调仓前 → 调仓后）"
        primary={`${formatPct(cashBuffer.beforePct)} → ${formatPct(cashBuffer.afterPct)}`}
        secondary={cashMoney}
      />
      <HairlineCell
        label="单一最大持仓 · HHI"
        primary={`${topBefore} → ${topAfter}`}
        secondary={`HHI ${Math.round(singleName.beforeHhi)} → ${Math.round(singleName.afterHhi)}`}
      />
      <HairlineCell
        label="第一行业集中度"
        primary={`${secBefore} → ${secAfter}`}
        secondary={`覆盖行业 ${sectorConcentration.rows.length} 个`}
      />
      <HairlineCell
        label={`非 ${data.baseCurrency} 汇率敞口`}
        primary={`${formatPct(fxExposure.nonBaseBeforePct)} → ${formatPct(fxExposure.nonBaseAfterPct)}`}
        secondary={`变化 ${fmtSignedPct(fxExposure.deltaNonBasePct)}`}
      />
    </div>
  );
}

function FxExposureTable({ data }: { data: RebalancePreviewData }) {
  if (data.fxExposure.rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold text-ink-muted">币种敞口分布</div>
      <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-y border-hairline">
        <table className="w-full min-w-[360px] text-left text-xs">
          <thead className="border-b border-hairline text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium">币种</th>
              <th className="px-3 py-2 text-right font-medium">调仓前</th>
              <th className="px-3 py-2 text-right font-medium">调仓后</th>
              <th className="px-3 py-2 text-right font-medium">变动</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline font-figure tabular-nums">
            {data.fxExposure.rows.map((r) => (
              <tr
                key={r.currency}
                className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
              >
                <td className="px-3 py-2 font-medium text-ink-primary">
                  {r.currency}
                  {r.currency === data.baseCurrency ? (
                    <span className="ml-1.5 font-sans text-ink-muted">基础</span>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-right text-ink-secondary">
                  {formatPct(r.beforeWeightPct)}
                </td>
                <td className="px-3 py-2 text-right text-ink-primary">
                  {formatPct(r.afterWeightPct)}
                </td>
                <td className="px-3 py-2 text-right text-ink-secondary">
                  {fmtSignedPct(r.deltaWeightPct)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RiskDeltaRows({ rows }: { rows: RebalancePreviewData["riskDelta"]["rows"] }) {
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-y border-hairline">
      <table className="w-full min-w-[460px] text-left text-xs">
        <thead className="border-b border-hairline text-ink-muted">
          <tr>
            <th className="px-3 py-2 font-medium">标的</th>
            <th className="px-3 py-2 text-right font-medium">权重前→后</th>
            <th className="px-3 py-2 text-right font-medium">MCR 前→后</th>
            <th className="px-3 py-2 text-right font-medium">PCR 前→后</th>
            <th className="px-3 py-2 text-right font-medium">PCR 变动</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline font-figure tabular-nums">
          {rows.map((r) => (
            <tr
              key={r.ticker}
              className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
            >
              <td className="px-3 py-2">
                <TickerTag ticker={r.ticker} size={20} />
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {formatPct(r.beforeWeightPct)} → {formatPct(r.afterWeightPct)}
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {formatPct(r.beforeMcrPct)} → {formatPct(r.afterMcrPct)}
              </td>
              <td className="px-3 py-2 text-right text-ink-primary">
                {formatPct(r.beforePcrPct)} → {formatPct(r.afterPcrPct)}
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {fmtSignedPct(r.deltaPcrPct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RiskDeltaTable({ data }: { data: RebalancePreviewData["riskDelta"] }) {
  if (data.status === "omitted") {
    return (
      <div className="border-y border-hairline py-2.5 text-xs text-ink-muted">
        覆盖率 {formatPct(data.navCoveragePct)}，已省略 MCR/PCR 变化
        {data.reason ? `（${data.reason}）` : ""}。
      </div>
    );
  }
  const volLine =
    data.beforeVolPct !== null && data.afterVolPct !== null && data.deltaVolPct !== null
      ? `组合波动 ${formatPct(data.beforeVolPct)} → ${formatPct(data.afterVolPct)}（${fmtSignedPct(data.deltaVolPct)}）`
      : null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-ink-muted">风险贡献 MCR / PCR 变化</span>
        {volLine ? (
          <span className="font-figure text-ink-secondary tabular-nums">{volLine}</span>
        ) : null}
      </div>
      <RiskDeltaRows rows={data.rows} />
    </div>
  );
}

export function RebalancePreviewResult({ data }: { data: RebalancePreviewData }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink-muted">预演结果（调仓前 → 调仓后）</span>
          <Badge variant="titanium">
            {data.basis === "ledger" ? "账本 NAV 口径" : "研究权重口径"}
          </Badge>
          {!data.zeroLeverageOk ? <Badge variant="fail">现金不足 · 触发零杠杆红线</Badge> : null}
          {data.shortSellBlocked ? (
            <Badge variant="warn">减仓超现有权重 · 已截断防卖空</Badge>
          ) : null}
        </div>
        {data.totalNav > 0 ? (
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            NAV {formatMoney(data.totalNav, data.baseCurrency)}
          </span>
        ) : null}
      </div>
      {data.warnings.length > 0 ? (
        <div className="divide-y divide-hairline border-y border-hairline text-xs text-status-warn">
          {data.warnings.map((w) => (
            <div key={w} className="py-2">
              {w}
            </div>
          ))}
        </div>
      ) : null}
      <RebalanceSummaryStrip data={data} />
      <FxExposureTable data={data} />
      <RiskDeltaTable data={data.riskDelta} />
    </div>
  );
}
