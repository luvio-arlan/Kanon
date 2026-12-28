"use client";

import { formatPct } from "@kanon/core";
import { Card } from "@kanon/ui";

function ContrastRow(p: {
  label: string;
  period: string | null;
  value: number | null;
  accent: boolean;
  maxAbs: number;
}) {
  const pctWidth =
    p.value === null ? 0 : Math.min(100, Math.max(4, (Math.abs(p.value) / p.maxAbs) * 100));
  const barTone = p.accent
    ? "bg-accent-coral"
    : (p.value ?? 0) < 0
      ? "bg-status-fail"
      : "bg-ink-primary/65";
  return (
    <tr className="border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <th scope="row" className="w-24 py-3 font-medium text-ink-primary">
        {p.label}
      </th>
      <td className="w-28 font-figure tabular-nums text-ink-muted">{p.period ?? "—"}</td>
      <td className="hidden px-3 py-3 @md:table-cell">
        {p.value !== null ? (
          <div className="h-1.5 w-full overflow-hidden rounded-pill bg-muted/85 shadow-input">
            <div
              className={`h-full rounded-pill transition-[width] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none ${barTone}`}
              style={{ width: `${pctWidth}%` }}
            />
          </div>
        ) : null}
      </td>
      <td
        className={`w-20 py-3 text-right font-figure font-semibold tabular-nums ${p.accent ? "text-accent-coral" : "text-ink-primary"}`}
      >
        {p.value === null ? "—" : `${formatPct(p.value)}`}
      </td>
    </tr>
  );
}

export function ExpectationsContrastCard(props: {
  historicalCagrPct: number | null;
  impliedCagrPct: number;
  baseCagrPct: number | null;
  period: string | null;
  horizonYears: number;
}) {
  const rows = [
    { label: "历史实绩", period: props.period, value: props.historicalCagrPct, accent: false },
    {
      label: "现价隐含",
      period: `未来 ${props.horizonYears} 年`,
      value: props.impliedCagrPct,
      accent: true,
    },
    {
      label: "中性假设",
      period: `未来 ${props.horizonYears} 年`,
      value: props.baseCagrPct,
      accent: false,
    },
  ];
  const maxAbs = Math.max(10, ...rows.map((r) => (r.value === null ? 0 : Math.abs(r.value))));
  return (
    <Card className="p-5">
      <table className="w-full text-left text-xs text-ink-secondary">
        <caption className="pb-3 text-left text-sm font-semibold text-ink-primary">
          每股收益复合增速对照
        </caption>
        <thead className="sr-only">
          <tr>
            <th>口径</th>
            <th>期间</th>
            <th>比例</th>
            <th>年化增速</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ContrastRow key={row.label} {...row} maxAbs={maxAbs} />
          ))}
        </tbody>
      </table>
    </Card>
  );
}
