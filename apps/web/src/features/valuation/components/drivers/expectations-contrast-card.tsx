"use client";

import { Card } from "@kanon/ui";

export function ExpectationsContrastCard(props: {
  historicalCagrPct: number | null;
  impliedCagrPct: number;
  baseCagrPct: number | null;
  period: string | null;
  horizonYears: number;
}) {
  const rows = [
    { label: "历史实绩", period: props.period, value: props.historicalCagrPct },
    { label: "现价隐含", period: `未来 ${props.horizonYears} 年`, value: props.impliedCagrPct },
    { label: "中性假设", period: `未来 ${props.horizonYears} 年`, value: props.baseCagrPct },
  ];
  return (
    <Card className="p-5">
      <table className="w-full text-left text-xs text-ink-secondary">
        <caption className="pb-3 text-left text-sm font-semibold text-ink-primary">
          每股收益复合增速
        </caption>
        <thead className="sr-only">
          <tr>
            <th>口径</th>
            <th>期间</th>
            <th>年化增速</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-hairline">
              <th scope="row" className="py-3 font-medium">
                {row.label}
              </th>
              <td>{row.period ?? "—"}</td>
              <td className="text-right font-mono font-semibold text-ink-primary tabular-nums">
                {row.value === null ? "—" : `${row.value.toFixed(1)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
