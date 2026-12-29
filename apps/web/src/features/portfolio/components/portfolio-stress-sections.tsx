"use client";

import {
  formatOdds,
  formatPct,
  formatWeightPct,
  type PortfolioStressReport,
  type PortfolioStressScenario,
  type PositionSizingRow,
  shortCompanyName,
} from "@kanon/core";
import { Badge, Button, cn, ProgressBar, RollingNumber, StatCard } from "@kanon/ui";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { formatKellyRange } from "../lib/kelly-range";

const ROLE_LABELS: Record<PositionSizingRow["portfolioRole"], string> = {
  watchlist: "观察",
  starter: "试探",
  core: "核心",
  exited: "清仓",
};

function formatStressPnl(pnlPct: number | null) {
  if (pnlPct === null) return { text: "—", delta: "未持仓", tone: "neutral" as const };
  const sign = pnlPct > 0 ? "+" : "";
  return {
    text: `${sign}${formatPct(pnlPct)}`,
    delta: pnlPct >= 0 ? "浮盈" : "浮亏",
    tone: pnlPct >= 0 ? ("pass" as const) : ("fail" as const),
  };
}

function formatStressOdds(allocatedPct: number, rr: number | null): string {
  if (allocatedPct === 0) return "—";
  return formatOdds(rr);
}

function describeStressOdds(allocatedPct: number, rr: number | null): string {
  if (allocatedPct === 0) return "待建仓";
  if (rr === null || rr <= 0) return "无法计算";
  if (rr >= 2) return "优选";
  return rr >= 1.2 ? "均衡" : "偏紧";
}

export function StressKpiStrip({ report }: { report: PortfolioStressReport }) {
  const rrText = formatStressOdds(report.allocatedWeightPct, report.portfolioRiskReward);
  const pnl = formatStressPnl(report.weightedUnrealizedPnlPct);

  return (
    <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
      <StatCard
        label="已配仓位"
        value={<RollingNumber value={report.allocatedWeightPct} suffix="%" decimals={1} />}
        caption={report.overAllocatedPct > 0 ? "超出满仓" : "现金"}
        delta={
          report.overAllocatedPct > 0
            ? formatWeightPct(report.overAllocatedPct)
            : formatWeightPct(report.cashBufferPct)
        }
        deltaTone={report.overAllocatedPct > 0 ? "warn" : "neutral"}
      />
      <StatCard
        label="加权赔率"
        value={rrText}
        caption="按仓位"
        delta={describeStressOdds(report.allocatedWeightPct, report.portfolioRiskReward)}
        deltaTone={
          report.allocatedWeightPct > 0 && (report.portfolioRiskReward ?? 0) >= 2
            ? "pass"
            : "neutral"
        }
      />
      <StatCard
        label="集中度 HHI"
        value={report.hhiConcentration}
        caption="含现金"
        delta={report.diversificationLabel}
      />
      <StatCard
        label="加权浮盈"
        value={pnl.text}
        caption="对比成本"
        delta={pnl.delta}
        deltaTone={pnl.tone}
      />
    </div>
  );
}

export function StressScenarioRow({ scenario }: { scenario: PortfolioStressScenario }) {
  const positive = scenario.portfolioImpactPct >= 0;
  const barWidth = Math.min(100, Math.max(4, Math.abs(scenario.portfolioImpactPct) * 2.4));
  const impactText = `${positive ? "+" : ""}${formatPct(scenario.portfolioImpactPct)}`;
  const investedText = `${scenario.investedImpactPct >= 0 ? "+" : ""}${formatPct(scenario.investedImpactPct)}`;

  return (
    <div className="space-y-2 rounded-control border border-hairline bg-surface p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink-primary">{scenario.label}</div>
          <div className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
            {scenario.assumption}
          </div>
        </div>
        <div className="shrink-0 text-right font-figure tabular-nums">
          <div
            className={cn(
              "text-base font-semibold whitespace-nowrap",
              positive ? "text-status-pass" : "text-status-fail",
            )}
          >
            {impactText}
          </div>
          <div className="whitespace-nowrap text-xs text-ink-muted">持仓部分 {investedText}</div>
        </div>
      </div>
      <ProgressBar value={barWidth} max={100} tone={positive ? "pass" : "fail"} size="md" />
      <div className="text-xs text-ink-muted">{scenario.driverNote}</div>
    </div>
  );
}

function SizingProgressBar({
  current,
  cap,
  overCap,
}: {
  current: number;
  cap: number;
  overCap: boolean;
}) {
  const fillPct = Math.min(100, (current / Math.max(1, cap)) * 100);
  return (
    <div className="mt-2 flex items-center gap-3">
      <ProgressBar
        value={Math.max(current > 0 ? 6 : 0, fillPct)}
        max={100}
        tone={overCap ? "fail" : "ink"}
        size="md"
        className="flex-1"
      />
      <span className="shrink-0 font-figure text-xs text-ink-secondary tabular-nums">
        {formatWeightPct(current)} / 上限 {formatWeightPct(cap)}
      </span>
    </div>
  );
}

export function SizingLadderRow({
  row,
  onInspect,
}: {
  row: PositionSizingRow;
  onInspect: () => void;
}) {
  const pnlLabel =
    row.unrealizedPnlPct !== null
      ? `${row.unrealizedPnlPct >= 0 ? "+" : ""}${formatPct(row.unrealizedPnlPct)}`
      : "未录成本";

  return (
    <div className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
      <CompanyMark ticker={row.ticker} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-ink-primary">
            {shortCompanyName(row.companyName)}
          </span>
          <span className="font-mono text-xs text-ink-muted">{row.ticker}</span>
          <Badge variant={row.overCap ? "fail" : "titanium"}>
            {ROLE_LABELS[row.portfolioRole]}
          </Badge>
          {row.overCap ? <Badge variant="fail">超上限</Badge> : null}
        </div>
        <SizingProgressBar
          current={row.currentWeightPct}
          cap={row.targetMaxWeightPct}
          overCap={row.overCap}
        />
        <div className="mt-1.5 flex flex-wrap items-center gap-3 font-figure text-xs text-ink-muted tabular-nums">
          <span>
            半凯利 {formatKellyRange(row.kellyMinPct, row.kellyMaxPct)}
            {row.kellyMaxPct === null ? " 暂不测算" : null}
          </span>
          <span>·</span>
          <span>CAGR {formatPct(row.baseCagrPct)}</span>
          <span>·</span>
          <span>浮盈 {pnlLabel}</span>
        </div>
      </div>
      <Button variant="outline" size="xs" onClick={onInspect}>
        <IconAdjustmentsHorizontal size={13} stroke={1.5} />
        <span>调仓</span>
      </Button>
    </div>
  );
}
