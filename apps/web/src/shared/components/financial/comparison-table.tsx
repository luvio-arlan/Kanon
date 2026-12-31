"use client";

import {
  COMPARISON_METRICS,
  type FinancialChange,
  type FinancialComparison,
  formatFinancialChange,
} from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { COMPARISON_METHOD, formatPeriodValue, sourceLine } from "./comparison-format";

function ValueCell(p: { row: FinancialChange; field: "from" | "to" }) {
  const value = formatPeriodValue(p.row, p.field);
  return (
    <td
      className={cn(
        "px-1 py-2 text-right tabular-nums @lg:px-4 @lg:py-2.5",
        p.field === "to" ? "font-medium text-ink-primary" : "text-ink-secondary",
      )}
    >
      <Tooltip
        content={
          p.row[p.field] == null
            ? (p.row.reason ?? "快照缺少该值")
            : formatPeriodValue(p.row, p.field, true)
        }
      >
        <span>{value}</span>
      </Tooltip>
    </td>
  );
}

function DeltaBar({ value, scale }: { value: number; scale: number }) {
  const width = scale ? (Math.abs(value) * 50) / scale : 0;
  return (
    <div aria-hidden="true" className="relative hidden h-5 w-full items-center @2xl:flex">
      <span className="absolute inset-x-0 h-px bg-hairline" />
      <span className="absolute left-1/2 h-3 w-px bg-ink-muted" />
      <span
        className={cn(
          "absolute h-1.5 rounded-pill",
          value < 0 ? "right-1/2 bg-ink-muted" : "left-1/2 bg-voice-3",
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

function ChangeRow({ row, scale }: { row: FinancialChange; scale: number }) {
  const bar = row.key !== "grossMarginPct" && row.delta !== null;
  return (
    <tr className="border-t border-hairline hover:bg-muted/45">
      <th
        scope="row"
        className="py-2 pl-2 text-left font-sans font-medium text-ink-secondary @sm:pl-4 @lg:pl-6"
      >
        {COMPARISON_METRICS[row.key]}
      </th>
      <ValueCell row={row} field="from" />
      <ValueCell row={row} field="to" />
      <td className="hidden w-[22%] px-3 @2xl:table-cell">
        {bar ? <DeltaBar value={row.delta ?? 0} scale={scale} /> : null}
      </td>
      <td className="whitespace-nowrap py-2 pl-1 pr-2 text-right font-medium text-ink-primary @sm:pr-4 @lg:pr-6">
        {row.reason ? (
          <Tooltip content={row.reason}>
            <span className="cursor-help text-ink-muted underline decoration-dotted underline-offset-4">
              —
            </span>
          </Tooltip>
        ) : (
          formatFinancialChange(row)
        )}
      </td>
    </tr>
  );
}

function ComparisonNotes({ report }: { report: FinancialComparison }) {
  const missing = report.rows.filter((r) => r.reason);
  const derived = report.rows.filter((r) => r.derived).map((r) => COMPARISON_METRICS[r.key]);
  return (
    <details className="group border-t border-hairline px-3 text-xs leading-relaxed text-ink-secondary @lg:px-6">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 py-3 [&::-webkit-details-marker]:hidden">
        <span className="tabular-nums">{sourceLine(report)}</span>
        <span className="inline-flex items-center gap-1 font-medium">
          {missing.length ? `${missing.length} 项缺口 · ` : ""}计算口径
          <IconChevronDown stroke={1.5} size={13} className="group-open:rotate-180" />
        </span>
      </summary>
      <div className="space-y-1 pb-4">
        <p className="@sm:hidden">
          {report.from} 截止 {report.fromEnd ?? "日期缺失"} · {report.to} 截止{" "}
          {report.toEnd ?? "日期缺失"}
        </p>
        <p>{COMPARISON_METHOD} B 为十亿，M 为百万。EPS 单位为美元/股。</p>
        <p className="hidden @2xl:block">
          横线以零为中心，按表内最大绝对变化率共用刻度。基点差单列。
        </p>
        {derived.length ? <p>含累计值拆分或指标推算的项目有{derived.join("、")}。</p> : null}
        {missing.map((r) => (
          <p key={r.key}>
            {COMPARISON_METRICS[r.key]} · {r.reason}
          </p>
        ))}
      </div>
    </details>
  );
}

function PeriodHeading({ label, date }: { label: string; date?: string }) {
  return (
    <th scope="col" className="px-1 py-2 text-right font-medium @lg:px-4">
      <span className="block text-ink-primary">{label}</span>
      <span className="hidden font-figure font-normal tabular-nums @sm:block">
        {date ?? "截止日缺失"}
      </span>
    </th>
  );
}

export function ComparisonTable({ report }: { report: FinancialComparison }) {
  const scale = Math.max(
    0,
    ...report.rows.filter((r) => r.key !== "grossMarginPct").map((r) => Math.abs(r.delta ?? 0)),
  );
  return (
    <div className="@container">
      <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
        <table
          aria-label="两期财务对比"
          className="w-full min-w-[296px] border-collapse font-figure text-xs tabular-nums @lg:text-sm"
        >
          <thead className="bg-muted/45 font-sans text-xs text-ink-secondary">
            <tr>
              <th scope="col" className="pl-2 text-left font-medium @sm:pl-4 @lg:pl-6">
                指标
              </th>
              <PeriodHeading label={report.from} date={report.fromEnd} />
              <PeriodHeading label={report.to} date={report.toEnd} />
              <th scope="col" className="hidden text-center font-medium @2xl:table-cell">
                变化率
              </th>
              <th scope="col" className="pr-2 text-right font-medium @sm:pr-4 @lg:pr-6">
                变动
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <ChangeRow key={row.key} row={row} scale={scale} />
            ))}
          </tbody>
        </table>
      </div>
      <ComparisonNotes report={report} />
    </div>
  );
}
