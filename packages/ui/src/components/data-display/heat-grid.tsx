"use client";

import { cn } from "../../lib/cn";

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
  /** `null` renders an inert dash (parameter pair not runnable). */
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
    return "bg-accent-coral text-ink-inverse font-semibold shadow-coral-glow ring-1 ring-accent-coral";
  }
  const ring = isCrosshair ? "ring-1 ring-strong" : "border border-hairline";
  if (tone === "pass") return cn("bg-status-pass-soft/75 text-status-pass", ring);
  if (tone === "fail") return cn("bg-status-fail-soft/70 text-status-fail", ring);
  return cn("bg-surface text-ink-primary", ring);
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
  return (
    <td className="p-0">
      <button
        type="button"
        onMouseEnter={() => grid.onHover(coord)}
        onFocus={() => grid.onHover(coord)}
        onClick={onSelect ? () => onSelect(coord) : undefined}
        title={onSelect ? grid.selectTitle : undefined}
        className={cn(
          "block w-full rounded-control px-2.5 py-3 text-center transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral",
          onSelect
            ? "cursor-pointer hover:-translate-y-px hover:shadow-button active:translate-y-0"
            : "cursor-default",
          toneClass(cell.tone, isCenter, isCrosshair),
          grid.flashKey === cell.key && "kanon-cell-flash",
        )}
      >
        <div className="text-base font-medium">{cell.primary}</div>
        {cell.secondary ? <div className="mt-0.5 text-xs opacity-80">{cell.secondary}</div> : null}
      </button>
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
              "rounded-control px-2 py-1.5 text-center font-medium transition-colors",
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

/** Crosshair heat grid shared by the 5×5 valuation matrix and the Strategy Lab sensitivity map. */
export function HeatGrid(props: HeatGridProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-1.5 font-mono text-xs tabular-nums">
        <HeadRow corner={props.corner} colLabels={props.colLabels} activeCol={props.hovered?.c} />
        <tbody>
          {props.rowLabels.map((label, r) => (
            <tr key={label}>
              <td
                className={cn(
                  "rounded-control px-2 py-2 font-medium transition-colors",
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
