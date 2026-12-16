"use client";

import {
  calculatePeerCompsTable,
  type MarketQuoteSnapshot,
  type PeerCompRow,
  type PeerCompsMedians,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import { Badge, buttonVariants, Card, cn, formatMoney, MarketSessionBadge } from "@kanon/ui";
import { IconArrowUpRight, IconChartHistogram } from "@tabler/icons-react";
import Link from "next/link";
import { useMemo } from "react";
import { ValuationGapText } from "@/shared/components/valuation-signals";

function formatPct(val: number | null, signed = false): string {
  if (val === null) return "—";
  const prefix = signed && val > 0 ? "+" : "";
  return `${prefix}${val.toFixed(1)}%`;
}

function PeerMetricsCells({ row, currency }: { row: PeerCompRow; currency: string }) {
  const gapLabel =
    row.weightGapPct > 1
      ? `可增 +${row.weightGapPct.toFixed(0)}%`
      : row.weightGapPct < -1
        ? `超配 ${row.weightGapPct.toFixed(0)}%`
        : "均衡";
  return (
    <>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm text-ink-secondary tabular-nums">
        {formatPct(row.drawdownFrom52wHighPct)}
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm tabular-nums">
        <div className="font-semibold text-ink-primary">
          {formatMoney(row.baseTargetPrice, currency, { maximumFractionDigits: 1 })}
        </div>
        <div
          className={row.upsidePct >= 0 ? "text-xs text-status-pass" : "text-xs text-status-fail"}
        >
          {formatPct(row.upsidePct, true)}
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm text-ink-primary tabular-nums">
        {row.baseCagrPct.toFixed(1)}%
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm tabular-nums">
        <ValuationGapText
          marginPct={row.marginOfSafetyPct}
          label="premium"
          passAtPct={25}
          className="text-ink-primary"
        />
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm tabular-nums">
        <Badge variant={(row.riskRewardRatio ?? 99) >= 2.5 ? "pass" : "titanium"}>
          {row.riskRewardRatio !== null ? `${row.riskRewardRatio.toFixed(2)}×` : "∞"}
        </Badge>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs tabular-nums">
        <div className="text-ink-primary">
          {row.currentWeightPct}% / 凯利 {row.kellyMaxPct}%
        </div>
        <div className="text-ink-muted">{gapLabel}</div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs text-ink-secondary tabular-nums">
        {row.upcomingCatalysts} 项
      </td>
    </>
  );
}

function PeerCompTr({ row, currency }: { row: PeerCompRow; currency: string }) {
  return (
    <tr className="border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted/35">
      <td className="whitespace-nowrap px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Link
            href={`/thesis/${row.thesisId}`}
            className="text-sm font-semibold text-ink-primary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-accent-coral"
          >
            {row.companyName}
          </Link>
          <Badge variant="titanium" className="font-mono">
            {row.ticker}
          </Badge>
        </div>
        <div className="mt-0.5 text-xs text-ink-muted">{row.sectorTag}</div>
      </td>
      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm tabular-nums">
        <div className="font-medium text-ink-primary">{formatMoney(row.livePrice, currency)}</div>
        <div className="mt-0.5 flex items-center justify-end gap-1.5">
          {row.sessionState ? <MarketSessionBadge session={row.sessionState} compact /> : null}
          {row.belowHurdle15 ? (
            <span className="text-xs font-medium text-status-pass">买点内</span>
          ) : null}
        </div>
      </td>
      <PeerMetricsCells row={row} currency={currency} />
      <td className="whitespace-nowrap px-4 py-3.5 text-right">
        <Link
          href={`/thesis/${row.thesisId}?step=4`}
          className={cn(buttonVariants({ variant: "outline", size: "xs" }), "group/cta")}
        >
          <span>估值</span>
          <IconArrowUpRight
            size={13}
            stroke={1.5}
            className="transition-transform duration-150 group-hover/cta:-translate-y-0.5 group-hover/cta:translate-x-0.5"
          />
        </Link>
      </td>
    </tr>
  );
}

function MediansFooterRow({ medians }: { medians: PeerCompsMedians }) {
  return (
    <tr className="border-t border-strong bg-muted/55 font-mono text-xs font-semibold text-ink-primary tabular-nums">
      <td className="px-4 py-3 font-sans">组合中位数</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td
        className={`px-3 py-3 text-right ${(medians.upsidePct ?? 0) >= 0 ? "text-status-pass" : "text-status-fail"}`}
      >
        {formatPct(medians.upsidePct, true)}
      </td>
      <td className="px-3 py-3 text-right">{formatPct(medians.baseCagrPct)}</td>
      <td className="px-3 py-3 text-right">{formatPct(medians.marginOfSafetyPct)}</td>
      <td className="px-3 py-3 text-right">
        {medians.riskRewardRatio !== null ? `${medians.riskRewardRatio.toFixed(2)}×` : "—"}
      </td>
      <td className="px-3 py-3 text-right text-ink-muted">
        成熟度 {medians.readinessScore ?? "—"}%
      </td>
      <td className="px-3 py-3 text-right text-ink-muted">—</td>
      <td className="px-4 py-3" />
    </tr>
  );
}

const PEER_TABLE_HEADERS = [
  { label: "标的与赛道", cls: "px-4" },
  { label: "实时价 / 买点", cls: "px-3 text-right" },
  { label: "距 52W 高", cls: "px-3 text-right" },
  { label: "中性目标", cls: "px-3 text-right" },
  { label: "年化 CAGR", cls: "px-3 text-right" },
  { label: "安全边际", cls: "px-3 text-right" },
  { label: "赔率比", cls: "px-3 text-right" },
  { label: "现仓 / 凯利", cls: "px-3 text-right" },
  { label: "待验催化", cls: "px-3 text-right" },
  { label: "画布", cls: "px-4 text-right" },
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
        <div className="flex items-center gap-2">
          <IconChartHistogram size={17} stroke={1.5} className="text-accent-coral" />
          <span className="text-sm font-semibold text-ink-primary">同业预期横评</span>
        </div>
      </div>
      <div className="kanon-scroll-thin overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="bg-muted/45 text-xs font-medium text-ink-muted">
              {PEER_TABLE_HEADERS.map((h) => (
                <th key={h.label} className={`whitespace-nowrap py-3 ${h.cls}`}>
                  {h.label}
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
