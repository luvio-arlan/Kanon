import { formatPct, type RiskBreakdownBlock } from "@kanon/core";
import { TickerTag } from "@/shared/components/company/ticker-tag";

export function RiskContribTable({ rows }: { rows: RiskBreakdownBlock["contributions"] }) {
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-y border-hairline">
      <table className="w-full min-w-[440px] text-left text-xs">
        <thead className="border-b border-hairline text-ink-muted">
          <tr>
            <th className="px-3 py-2 font-medium">标的</th>
            <th className="px-3 py-2 text-right font-medium">NAV 权重</th>
            <th className="px-3 py-2 text-right font-medium">独立波动</th>
            <th className="px-3 py-2 text-right font-medium">边际 MCR</th>
            <th className="px-3 py-2 text-right font-medium">风险占比 PCR</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline font-figure tabular-nums">
          {rows.map((r) => (
            <tr
              key={r.ticker}
              className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
            >
              <td className="px-3 py-2">
                <TickerTag ticker={r.ticker} size={20} />
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">{formatPct(r.weightPct)}</td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {r.standaloneVolPct !== null ? `${formatPct(r.standaloneVolPct)}` : "—"}
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {r.mcrPct !== null ? `${formatPct(r.mcrPct)}` : "—"}
              </td>
              <td className="px-3 py-2 text-right font-medium text-ink-primary">
                {r.pcrPct !== null ? `${formatPct(r.pcrPct)}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
