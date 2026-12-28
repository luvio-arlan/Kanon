"use client";

import {
  calculatePeerCompsTable,
  formatOdds,
  formatPct,
  type MarketQuoteSnapshot,
  type PeerCompRow,
  type PeerCompsMedians,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import { Card } from "@kanon/ui";
import { useMemo } from "react";
import { ValuationGapText } from "@/shared/components/valuation-signals";
import { PeerCompTr } from "./peer-matrix-row";

function MediansFooterRow({ medians }: { medians: PeerCompsMedians }) {
  return (
    <tr className="border-t border-strong bg-muted/55 font-figure text-xs font-semibold text-ink-primary tabular-nums">
      <td className="py-3 pl-5 pr-3 font-sans">组合中位数</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td
        className={`px-3 py-3 text-right ${(medians.upsidePct ?? 0) >= 0 ? "text-status-pass" : "text-status-fail"}`}
      >
        {formatPct(medians.upsidePct, 1, { signed: true })}
      </td>
      <td className="px-3 py-3 text-right">
        {formatPct(medians.baseCagrPct, 1, { signed: true })}
      </td>
      <td className="px-3 py-3 text-right">
        <ValuationGapText marginPct={medians.marginOfSafetyPct} label="premium" />
      </td>
      <td className="px-3 py-3 text-right">{formatOdds(medians.riskRewardRatio)}</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td className="px-4 py-3" />
    </tr>
  );
}

const PEER_TABLE_HEADERS = [
  { label: "标的与赛道", cls: "pl-5 pr-3" },
  { label: "实时价 / 买点", cls: "px-3 text-right" },
  { label: "距 52W 高", cls: "px-3 text-right" },
  { label: "中性目标", cls: "px-3 text-right" },
  { label: "年化 CAGR", cls: "px-3 text-right" },
  { label: "安全边际", cls: "px-3 text-right" },
  { label: "赔率比", cls: "px-3 text-right" },
  { label: "现仓 / 凯利", cls: "px-3 text-right" },
  { label: "待验催化", cls: "px-3 text-right" },
  { label: "", cls: "w-12 pl-1 pr-4" },
] as const;

function PeerMatrixRows(p: {
  rows: readonly PeerCompRow[];
  medians: PeerCompsMedians;
  liveQuotes: Readonly<Record<string, MarketQuoteSnapshot>>;
}) {
  if (p.rows.length === 0) {
    return (
      <tr>
        <td colSpan={10} className="px-4 py-10 text-center text-xs text-ink-muted">
          暂无可横评的跟踪标的
        </td>
      </tr>
    );
  }
  return (
    <>
      {p.rows.map((row) => (
        <PeerCompTr
          key={row.thesisId}
          row={row}
          currency={resolveThesisCurrency({
            ticker: row.ticker,
            liveQuoteCurrency: p.liveQuotes[row.ticker]?.currency,
          })}
        />
      ))}
      <MediansFooterRow medians={p.medians} />
    </>
  );
}

export function PeerExpectationsMatrix({
  theses,
  liveQuotes,
}: {
  theses: readonly ThesisDetail[];
  liveQuotes: Readonly<Record<string, MarketQuoteSnapshot>>;
}) {
  const table = useMemo(() => calculatePeerCompsTable(theses, liveQuotes), [theses, liveQuotes]);
  return (
    <Card className="overflow-hidden">
      <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="bg-muted/45 text-xs font-medium text-ink-muted">
              {PEER_TABLE_HEADERS.map((h) => (
                <th key={h.label} className={`relative whitespace-nowrap py-3 ${h.cls}`}>
                  {h.label || <span className="sr-only">打开估值</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <PeerMatrixRows rows={table.rows} medians={table.medians} liveQuotes={liveQuotes} />
          </tbody>
        </table>
      </div>
    </Card>
  );
}
