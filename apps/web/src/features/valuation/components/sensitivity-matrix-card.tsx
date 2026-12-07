"use client";

import type { SensitivityCell, SensitivityMatrix } from "@kanon/core";
import { Card, HeatGrid, type HeatGridCell, type HeatGridCoord, SegmentedTabs } from "@kanon/ui";
import { useEffect, useState } from "react";

type MatrixMetric = "price" | "cagr";

const ZONE_TONE = { margin: "pass", balanced: "neutral", risk: "fail" } as const;
const cellKey = (cell: SensitivityCell) => `${cell.eps}-${cell.pe}`;

function toGridCell(cell: SensitivityCell, metric: MatrixMetric): HeatGridCell {
  const sign = cell.returnPct > 0 ? "+" : "";
  return {
    key: cellKey(cell),
    tone: ZONE_TONE[cell.zone],
    primary: metric === "price" ? `$${cell.targetPrice.toFixed(0)}` : `${cell.cagrPct.toFixed(1)}%`,
    secondary:
      metric === "price"
        ? `${sign}${cell.returnPct.toFixed(0)}%`
        : `$${cell.targetPrice.toFixed(0)}`,
  };
}

function MatrixHeader({
  caption,
  metric,
  onMetric,
}: {
  caption: string | null;
  metric: MatrixMetric;
  onMetric: (next: MatrixMetric) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
      <div className="flex flex-wrap items-baseline gap-3">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink-primary">
          5×5 估值敏感度矩阵
        </h3>
        {caption ? (
          <span className="font-mono text-xs text-ink-muted tabular-nums">{caption}</span>
        ) : null}
      </div>
      <SegmentedTabs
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

export function SensitivityMatrixCard({
  matrix,
  onSelectBaseCell,
}: {
  matrix: SensitivityMatrix;
  onSelectBaseCell?: (eps: number, pe: number) => void;
}) {
  const [hovered, setHovered] = useState<HeatGridCoord | null>(null);
  const [metric, setMetric] = useState<MatrixMetric>("price");
  const [flashKey, setFlashKey] = useState<string | null>(null);
  useEffect(() => {
    if (!flashKey) return;
    const t = setTimeout(() => setFlashKey(null), 650);
    return () => clearTimeout(t);
  }, [flashKey]);
  const activeCell = hovered ? matrix.rows[hovered.r]?.[hovered.c] : null;
  const caption = activeCell
    ? `EPS $${activeCell.eps.toFixed(2)} × ${activeCell.pe}x → $${activeCell.targetPrice.toFixed(1)} · CAGR ${activeCell.cagrPct.toFixed(1)}%`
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
    <Card className="overflow-hidden p-6 sm:p-7" onMouseLeave={() => setHovered(null)}>
      <MatrixHeader caption={caption} metric={metric} onMetric={setMetric} />
      <HeatGrid
        corner="EPS \ PE"
        rowLabels={matrix.epsSteps.map((eps) => `$${eps.toFixed(2)}`)}
        colLabels={matrix.peSteps.map((pe) => `${pe}x`)}
        cells={matrix.rows.map((row) => row.map((cell) => toGridCell(cell, metric)))}
        center={{ r: 2, c: 2 }}
        hovered={hovered}
        onHover={setHovered}
        onSelect={handleSelect}
        selectTitle="点击将该 (EPS, PE) 组合设为中性基准"
        flashKey={flashKey}
      />
    </Card>
  );
}
