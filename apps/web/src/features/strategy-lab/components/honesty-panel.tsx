"use client";

import type { BacktestRun } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Card, HeatGrid, type HeatGridCell, type HeatGridCoord } from "@kanon/ui";
import { useState } from "react";
import { AXIS_LABELS } from "../lib/lab-defaults";

type Honesty = BacktestRun["result"]["honesty"];
type Heatmap = Honesty["sensitivity"];

const fmt = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined ? "—" : v.toFixed(digits);

function HonestyFact(p: { label: string; value: string; tone?: "pass" | "fail" }) {
  const tone =
    p.tone === "fail"
      ? "text-status-fail"
      : p.tone === "pass"
        ? "text-status-pass"
        : "text-ink-primary";
  return (
    <div className="space-y-1 px-4 py-3.5">
      <div className="text-xs text-ink-muted">{p.label}</div>
      <div className={`font-figure text-xl font-semibold tracking-[-0.02em] tabular-nums ${tone}`}>
        {p.value}
      </div>
    </div>
  );
}

function sharpeTone(v: number | null): HeatGridCell["tone"] {
  if (v === null) return "neutral";
  if (v >= 0.5) return "pass";
  return v < 0 ? "fail" : "neutral";
}

function SensitivityHeat(p: {
  heat: Heatmap;
  hovered: HeatGridCoord | null;
  onHover: (c: HeatGridCoord | null) => void;
}) {
  const { heat } = p;
  const rowLabel = AXIS_LABELS[heat.rowKey] ?? heat.rowKey;
  const colLabel = AXIS_LABELS[heat.colKey] ?? heat.colKey;
  const cells = heat.sharpe.map((row, r) =>
    row.map((sharpe, c): HeatGridCell | null =>
      sharpe === null && heat.cagrPct[r]?.[c] === null
        ? null
        : {
            key: `${r}-${c}`,
            tone: sharpeTone(sharpe),
            primary: fmt(sharpe),
            secondary:
              heat.cagrPct[r]?.[c] === null ? undefined : `${fmt(heat.cagrPct[r]?.[c], 1)}%`,
          },
    ),
  );
  return (
    <HeatGrid
      corner={`${rowLabel} / ${colLabel}`}
      rowLabels={heat.rows.map(String)}
      colLabels={heat.cols.map(String)}
      cells={cells}
      center={{ r: heat.center[0], c: heat.center[1] }}
      hovered={p.hovered}
      onHover={p.onHover}
    />
  );
}

export function HonestyPanel({ run }: { run: BacktestRun }) {
  const h = run.result.honesty;
  const dsr = h.deflated?.deflatedSharpe ?? null;
  const pbo = h.pbo?.pbo ?? null;
  const mirror = run.result.leverageMirror;
  const [hovered, setHovered] = useState<HeatGridCoord | null>(null);
  return (
    <Card className="space-y-6 p-5" onMouseLeave={() => setHovered(null)}>
      <h3 className="text-reading font-semibold text-ink-primary">诚实面板</h3>
      <div className="grid grid-cols-2 divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-canvas/45 md:grid-cols-4 md:divide-x md:divide-y-0">
        <HonestyFact
          label="Deflated Sharpe"
          value={formatPct(dsr === null ? null : dsr * 100, 0)}
          tone={dsr === null ? undefined : dsr >= 0.95 ? "pass" : "fail"}
        />
        <HonestyFact
          label="PBO"
          value={formatPct(pbo === null ? null : pbo * 100, 0)}
          tone={pbo === null ? undefined : pbo <= 0.2 ? "pass" : "fail"}
        />
        <HonestyFact label="试验次数" value={String(h.experimentTrials)} />
        <HonestyFact
          label="样本外 Sharpe"
          value={`${fmt(h.walkForward?.outOfSampleSharpe)} / ${fmt(h.walkForward?.inSampleSharpe)}`}
        />
      </div>
      <SensitivityHeat heat={h.sensitivity} hovered={hovered} onHover={setHovered} />
      <p className="rounded-control border border-status-fail/20 bg-status-fail-soft/45 px-3.5 py-2.5 font-figure text-xs tabular-nums text-ink-secondary">
        <span className="font-semibold text-status-fail">{mirror.leverage}× 杠杆镜像</span> ·
        最大回撤{" "}
        <span className="font-semibold text-status-fail">{formatPct(mirror.maxDrawdownPct)}</span> ·{" "}
        {mirror.horizonDays} 日内强平概率{" "}
        <span className="font-semibold text-status-fail">
          {formatPct(mirror.marginCallProbabilityPct)}
        </span>
        {mirror.wipedOut ? <span className="font-semibold text-status-fail"> · 曾归零</span> : ""}
      </p>
    </Card>
  );
}
