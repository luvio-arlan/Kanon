"use client";

import {
  calculateHurdleLadder,
  describeHurdleLadderGap,
  describeMissingOdds,
  formatPct,
  type HurdleRung,
  type ValuationScenarioSummary,
} from "@kanon/core";
import { Badge, Card, cn, currencyPrefix, RollingNumber } from "@kanon/ui";
import { IconCheck, IconClockHour4 } from "@tabler/icons-react";

function HurdleRungCell({ rung, prefix }: { rung: HurdleRung; prefix: string }) {
  return (
    <div
      className={cn(
        "rounded-control border px-3.5 py-3 transition-colors",
        rung.met ? "border-status-pass/35 bg-status-pass-soft/40" : "border-hairline bg-surface",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-figure font-semibold text-ink-primary tabular-nums">
          {rung.hurdlePct}% IRR 买点
        </span>
        {rung.met ? (
          <IconCheck size={14} stroke={1.5} className="text-status-pass" />
        ) : (
          <IconClockHour4 size={14} stroke={1.5} className="text-ink-muted" />
        )}
      </div>
      <div className="mt-1.5 font-figure text-lg font-semibold text-ink-primary tabular-nums">
        <RollingNumber value={rung.entryPrice} prefix={prefix} decimals={1} />
      </div>
      <div
        className={cn(
          "mt-1 whitespace-nowrap font-figure text-xs tabular-nums",
          rung.met ? "text-status-pass" : "text-ink-muted",
        )}
      >
        {rung.met
          ? `已达买点 · 垫 ${formatPct(rung.gapFromCurrentPct, 1, { signed: true })}`
          : `需回调 ${formatPct(rung.gapFromCurrentPct)}`}
      </div>
    </div>
  );
}

function HurdleLadderUnavailable({ summary }: { summary: ValuationScenarioSummary }) {
  return (
    <Card className="space-y-2 p-5">
      <h3 className="text-reading font-semibold tracking-[-0.015em] text-ink-primary">
        复利门槛买点阶梯
      </h3>
      <p className="text-xs text-ink-muted">
        — 无法计算：{describeHurdleLadderGap(summary) ?? "估值输入不完整"}
      </p>
    </Card>
  );
}

export function HurdleLadderCard({
  summary,
  currency,
}: {
  summary: ValuationScenarioSummary;
  currency?: string;
}) {
  const prefix = currencyPrefix(currency);
  const ladder = calculateHurdleLadder(summary);
  if (!ladder) return <HurdleLadderUnavailable summary={summary} />;
  const breakevenLabel =
    ladder.breakevenWinRatePct === null
      ? `—（${describeMissingOdds(summary) ?? "输入不完整"}）`
      : formatPct(ladder.breakevenWinRatePct);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-reading font-semibold tracking-[-0.015em] text-ink-primary">
          复利门槛买点阶梯
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="titanium" className="font-figure tabular-nums">
            期望回报 {ladder.expectedValueReturnPct >= 0 ? "+" : ""}
            {formatPct(ladder.expectedValueReturnPct)}
          </Badge>
          <Badge variant="default" className="font-figure tabular-nums">
            盈亏平衡胜率 {breakevenLabel}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
        {ladder.rungs.map((rung) => (
          <HurdleRungCell key={rung.hurdlePct} rung={rung} prefix={prefix} />
        ))}
      </div>
    </Card>
  );
}
