"use client";

import type { SecAnnualFinancial } from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Tooltip } from "@kanon/ui";
import type { ReactNode } from "react";
import { formatCompact } from "../../lib/forensic-cells";

export interface RestatementMarker {
  concept: string;
  periodEnd: string;
  originalValue: number;
  restatedValue: number;
  restatedAccession: string;
  kind?: "restatement" | "split_recast";
}

function formatSignedEps(value: number | null): string {
  if (value === null) return "—";
  return `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}`;
}

function findRestatement(
  restatements: readonly RestatementMarker[],
  periodEnd: string | undefined,
  concept: string,
): RestatementMarker | undefined {
  if (!periodEnd || restatements.length === 0) return undefined;
  return restatements.find(
    (r) => r.periodEnd === periodEnd && r.concept === concept && r.kind !== "split_recast",
  );
}

function RestatedValue({
  marker,
  children,
}: {
  marker: RestatementMarker | undefined;
  children: ReactNode;
}) {
  if (!marker) return <>{children}</>;
  return (
    <Tooltip
      variant="glass"
      content={
        <div className="px-3 py-2 font-mono text-xs tabular-nums">
          <div className="font-sans font-medium text-ink-primary">财报重述记录</div>
          <div className="mt-1 text-ink-secondary">
            {marker.originalValue} → {marker.restatedValue}
          </div>
          <div className="mt-0.5 text-ink-muted">{marker.restatedAccession}</div>
        </div>
      }
    >
      <span className="cursor-help underline decoration-accent-coral underline-offset-4">
        {children}
      </span>
    </Tooltip>
  );
}

function SecAnnualRow({
  row,
  restatements,
}: {
  row: SecAnnualFinancial;
  restatements: readonly RestatementMarker[];
}) {
  const netClass = (row.netIncome ?? 0) < 0 ? "text-status-fail" : "text-ink-secondary";
  const fcfClass = (row.freeCashFlow ?? 0) < 0 ? "text-status-fail" : "text-status-pass";
  const revMark = findRestatement(restatements, row.periodEndDate, "revenue");
  const niMark = findRestatement(restatements, row.periodEndDate, "net_income");
  const epsMark = findRestatement(restatements, row.periodEndDate, "diluted_eps");

  return (
    <tr className="border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55">
      <td className="px-5 py-2.5 font-semibold text-ink-primary">{row.fiscalYear}</td>
      <td className="px-3.5 py-2.5 text-right text-ink-primary">
        <RestatedValue marker={revMark}>{formatCompact(row.revenue)}</RestatedValue>
      </td>
      <td className="px-3.5 py-2.5 text-right text-ink-primary">
        {row.grossMarginPct !== null ? `${formatPct(row.grossMarginPct)}` : "—"}
      </td>
      <td className={`px-3.5 py-2.5 text-right ${netClass}`}>
        <RestatedValue marker={niMark}>{formatCompact(row.netIncome)}</RestatedValue>
      </td>
      <td className={`px-3.5 py-2.5 text-right ${fcfClass}`}>{formatCompact(row.freeCashFlow)}</td>
      <td className="px-5 py-2.5 text-right font-medium text-ink-primary">
        <RestatedValue marker={epsMark}>{formatSignedEps(row.dilutedEps)}</RestatedValue>
      </td>
    </tr>
  );
}

export function SecTableGrid({
  annuals,
  restatements,
}: {
  annuals: readonly SecAnnualFinancial[];
  restatements: readonly RestatementMarker[];
}) {
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse font-mono text-sm tabular-nums">
        <thead>
          <tr className="bg-muted/45 font-sans text-xs text-ink-muted">
            <th className="px-5 py-3 text-left font-medium">财年</th>
            <th className="px-3.5 py-3 text-right font-medium">营业收入</th>
            <th className="px-3.5 py-3 text-right font-medium">毛利率</th>
            <th className="px-3.5 py-3 text-right font-medium">净利润</th>
            <th className="px-3.5 py-3 text-right font-medium">自由现金流</th>
            <th className="px-5 py-3 text-right font-medium">稀释 EPS</th>
          </tr>
        </thead>
        <tbody>
          {annuals.map((row) => (
            <SecAnnualRow key={row.fiscalYear} row={row} restatements={restatements} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
