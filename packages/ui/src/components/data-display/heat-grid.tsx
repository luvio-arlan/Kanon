"use client";

import { cn } from "../../lib/cn";
import { Tooltip } from "../overlays/tooltip";

export type HeatTone = "pass" | "neutral" | "fail";

export interface HeatGridCell {
  key: string;
  primary: string;
  secondary?: string;
  tone: HeatTone;
}

export interface HeatGridCoord {
  r: number;
  c: number;
}

export interface HeatGridProps {
  corner: string;
  rowLabels: readonly string[];
  colLabels: readonly string[];
  cells: readonly (readonly (HeatGridCell | null)[])[];
  center?: HeatGridCoord;
  hovered: HeatGridCoord | null;
  onHover: (coord: HeatGridCoord | null) => void;
  onSelect?: (coord: HeatGridCoord) => void;
  selectTitle?: string;
  flashKey?: string | null;
}

function toneClass(tone: HeatTone, isCenter: boolean, isCrosshair: boolean): string {
  if (isCenter) {
    return "border border-accent-coral bg-accent-coral text-ink-inverse font-semibold shadow-coral-glow";
  }
  const edge = isCrosshair ? "border border-strong shadow-button" : "border border-hairline";
  if (tone === "pass") return cn("bg-status-pass-soft/75 text-status-pass", edge);
  if (tone === "fail") return cn("bg-status-fail-soft/70 text-status-fail", edge);
  return cn("bg-surface text-ink-primary", edge);
}

function GridCell(p: { cell: HeatGridCell | null; coord: HeatGridCoord; grid: HeatGridProps }) {
  const { cell, coord, grid } = p;
  if (!cell) {
    return <td className="px-2.5 py-3 text-center text-ink-muted">—</td>;
  }
  const isCenter = grid.center?.r === coord.r && grid.center?.c === coord.c;
  const isCrosshair =
    grid.hovered !== null && (grid.hovered.r === coord.r || grid.hovered.c === coord.c);
  const onSelect = grid.onSelect;
  const cellCls = cn(
    "block w-full rounded-control px-2.5 py-3 text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral",
    onSelect
      ? "cursor-pointer hover:-translate-y-px hover:shadow-button active:translate-y-0 motion-reduce:hover:translate-y-0"
      : "cursor-default",
    toneClass(cell.tone, isCenter, isCrosshair),
    grid.flashKey === cell.key && "kanon-cell-flash",
  );
  return (
    <td className="p-0">
      <Tooltip content={onSelect ? grid.selectTitle : undefined}>
        <button
          type="button"
          onMouseEnter={() => grid.onHover(coord)}
          onMouseLeave={() => grid.onHover(null)}
          onFocus={() => grid.onHover(coord)}
          onBlur={() => grid.onHover(null)}
          onClick={onSelect ? () => onSelect(coord) : undefined}
          className={cellCls}
        >
          <div className="text-base font-medium">{cell.primary}</div>
          {cell.secondary ? (
            <div className="mt-0.5 text-xs opacity-80">{cell.secondary}</div>
          ) : null}
        </button>
      </Tooltip>
    </td>
  );
}

function HeadRow({
  corner,
  colLabels,
  activeCol,
}: {
  corner: string;
  colLabels: readonly string[];
  activeCol?: number;
}) {
  return (
    <thead>
      <tr>
        <th className="px-2 py-1.5 text-left font-sans font-medium text-ink-muted">{corner}</th>
        {colLabels.map((label, c) => (
          <th
            key={label}
            className={cn(
              "rounded-badge px-2 py-1.5 text-center font-medium transition-colors duration-150 ease-[var(--ease-kanon)]",
              activeCol === c ? "bg-muted text-ink-primary" : "text-ink-secondary",
            )}
          >
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function HeatGrid(props: HeatGridProps) {
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-1.5 font-figure text-xs tabular-nums">
        <HeadRow corner={props.corner} colLabels={props.colLabels} activeCol={props.hovered?.c} />
        <tbody>
          {props.rowLabels.map((label, r) => (
            <tr key={label}>
              <td
                className={cn(
                  "rounded-badge px-2 py-2 font-medium transition-colors duration-150 ease-[var(--ease-kanon)]",
                  props.hovered?.r === r ? "bg-muted text-ink-primary" : "text-ink-secondary",
                )}
              >
                {label}
              </td>
              {props.colLabels.map((colLabel, c) => (
                <GridCell
                  key={colLabel}
                  cell={props.cells[r]?.[c] ?? null}
                  coord={{ r, c }}
                  grid={props}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
