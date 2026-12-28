"use client";

import type { SensitivityCell, SensitivityMatrix } from "@kanon/core";
import { formatPct } from "@kanon/core";
import {
  Card,
  formatMoney,
  HeatGrid,
  type HeatGridCell,
  type HeatGridCoord,
  SegmentedTabs,
} from "@kanon/ui";
import { useEffect, useState } from "react";

type MatrixMetric = "price" | "cagr";

const ZONE_TONE = { margin: "pass", balanced: "neutral", risk: "fail" } as const;
const cellKey = (cell: SensitivityCell) => `${cell.eps}-${cell.pe}`;

function toGridCell(cell: SensitivityCell, metric: MatrixMetric, currency: string): HeatGridCell {
  const price = formatMoney(cell.targetPrice, currency, { maximumFractionDigits: 0 });
  return {
    key: cellKey(cell),
    tone: ZONE_TONE[cell.zone],
    primary: metric === "price" ? price : formatPct(cell.cagrPct),
    secondary: metric === "price" ? formatPct(cell.returnPct, 0, { signed: true }) : price,
  };
}

function MatrixHeader({
  caption,
  selectable,
  metric,
  onMetric,
}: {
  caption: string | null;
  selectable: boolean;
  metric: MatrixMetric;
  onMetric: (next: MatrixMetric) => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
      <div className="min-w-0 space-y-1">
        <h3 className="text-reading font-semibold tracking-[-0.015em] text-ink-primary">
          5×5 估值敏感度矩阵
        </h3>
        <div className="min-h-[18px] font-figure text-xs tabular-nums text-ink-muted">
          {caption ??
            (selectable ? "悬停查看组合 · 点击任一格设为中性基准" : "悬停查看目标价与年化回报")}
        </div>
      </div>
      <SegmentedTabs
        ariaLabel="敏感性指标"
        selectionOnly
        layoutId="sensitivity-metric-mode"
        value={metric}
        onChange={onMetric}
        items={[
          { id: "price", label: "目标价" },
          { id: "cagr", label: "年化 CAGR" },
        ]}
      />
    </div>
  );
}

function MatrixZoneLegend() {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-end gap-4 border-t border-hairline pt-3 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-status-pass" />
        安全边际
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-ink-muted/45" />
        均衡区间
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-status-fail" />
        风险区间
      </span>
    </div>
  );
}

function useTimedFlash() {
  const [flashKey, setFlashKey] = useState<string | null>(null);
  useEffect(() => {
    if (!flashKey) return;
    const t = setTimeout(() => setFlashKey(null), 650);
    return () => clearTimeout(t);
  }, [flashKey]);
  return [flashKey, setFlashKey] as const;
}

export function SensitivityMatrixCard({
  matrix,
  currency = "USD",
  onSelectBaseCell,
}: {
  matrix: SensitivityMatrix;
  currency?: string;
  onSelectBaseCell?: (eps: number, pe: number) => void;
}) {
  const [hovered, setHovered] = useState<HeatGridCoord | null>(null);
  const [metric, setMetric] = useState<MatrixMetric>("price");
  const [flashKey, setFlashKey] = useTimedFlash();
  const activeCell = hovered ? matrix.rows[hovered.r]?.[hovered.c] : null;
  const caption = activeCell
    ? `EPS ${formatMoney(activeCell.eps, currency)} × ${activeCell.pe}x → ${formatMoney(activeCell.targetPrice, currency, { maximumFractionDigits: 1 })} · CAGR ${formatPct(activeCell.cagrPct)}`
    : null;
  const handleSelect = onSelectBaseCell
    ? ({ r, c }: HeatGridCoord) => {
        const cell = matrix.rows[r]?.[c];
        if (!cell) return;
        setFlashKey(cellKey(cell));
        onSelectBaseCell(cell.eps, cell.pe);
      }
    : undefined;

  return (
    <Card className="overflow-hidden p-6 @md:p-7" onMouseLeave={() => setHovered(null)}>
      <MatrixHeader
        caption={caption}
        selectable={Boolean(onSelectBaseCell)}
        metric={metric}
        onMetric={setMetric}
      />
      <HeatGrid
        corner="EPS / PE"
        rowLabels={matrix.epsSteps.map((eps) => formatMoney(eps, currency))}
        colLabels={matrix.peSteps.map((pe) => `${pe}x`)}
        cells={matrix.rows.map((row) => row.map((cell) => toGridCell(cell, metric, currency)))}
        center={{ r: 2, c: 2 }}
        hovered={hovered}
        onHover={setHovered}
        onSelect={handleSelect}
        selectTitle="点击将该 (EPS, PE) 组合设为中性基准"
        flashKey={flashKey}
      />
      <MatrixZoneLegend />
    </Card>
  );
}
