import type { KellyWeightSuggestion, ThesisDetail } from "@kanon/core";
import { formatMoney } from "@kanon/ui";
import { formatKellyRange } from "../lib/kelly-range";

export function PositionSummaryGrid(p: {
  thesis: ThesisDetail;
  kelly: KellyWeightSuggestion;
  currency: string;
}) {
  const { thesis, kelly, currency } = p;
  const cells = [
    { label: "当前 / 上限", val: `${thesis.currentWeightPct}% / ${thesis.targetMaxWeightPct}%` },
    {
      label: "持仓均价",
      val: thesis.avgCostBasis
        ? formatMoney(thesis.avgCostBasis, currency, { maximumFractionDigits: 1 })
        : "未建仓",
    },
    {
      label: "半凯利建议",
      val: formatKellyRange(kelly.minPct, kelly.unsized ? null : kelly.maxPct),
      cls: kelly.maxPct > 0 ? "text-status-pass" : undefined,
    },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 font-figure text-xs tabular-nums">
      {cells.map((c) => (
        <div key={c.label} className="rounded-control bg-muted/50 px-2.5 py-2">
          <div className="font-sans text-ink-muted">{c.label}</div>
          <div className={`mt-0.5 font-semibold ${c.cls ?? "text-ink-primary"}`}>{c.val}</div>
        </div>
      ))}
    </div>
  );
}
