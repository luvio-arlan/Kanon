"use client";

import {
  type IndustryPeerRow,
  type MarketBenchmarkResponse,
  MarketBenchmarkResponseSchema,
  resolveThesisCurrency,
} from "@kanon/core";
import { Button, Card, formatMoney } from "@kanon/ui";
import { IconRefresh } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { buildMarketHeaders } from "@/shared/lib/client-provider-storage";
import { kanonFetch } from "@/shared/lib/kanon-fetch";
import { benchmarkRequestUrl, isBenchmarkPriceStale } from "../../lib/benchmark-price-basis";
import { ConsensusCard, ValuationBandCard } from "./benchmark-summary-cards";

function PeerTableRow({ p }: { p: IndustryPeerRow }) {
  const fmtPct = (v: number | null) => (v !== null ? `${v}%` : "—");
  const fmtMult = (v: number | null) => (v !== null ? `${v}×` : "—");
  const roicTone =
    p.roicPct === null
      ? "text-ink-muted"
      : p.roicPct >= 15
        ? "text-status-pass"
        : p.roicPct < 0
          ? "text-status-fail"
          : "text-ink-primary";
  return (
    <tr className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55">
      <td className="px-4 py-3 font-sans">
        <span className="font-mono font-semibold text-ink-primary">{p.ticker}</span>{" "}
        <span className="text-ink-muted">{p.companyName}</span>
      </td>
      <td className="px-3 py-3 text-right text-ink-primary">
        {p.price
          ? formatMoney(p.price, resolveThesisCurrency({ ticker: p.ticker }), {
              maximumFractionDigits: 1,
            })
          : "—"}
      </td>
      <td className="px-3 py-3 text-right text-ink-primary">{fmtPct(p.revenueGrowthPct)}</td>
      <td className="px-3 py-3 text-right text-ink-primary">{fmtPct(p.grossMarginPct)}</td>
      <td className={`px-3 py-3 text-right ${roicTone}`}>{fmtPct(p.roicPct)}</td>
      <td className="px-3 py-3 text-right text-ink-primary">
        {p.trailingPe !== null && p.trailingPe !== undefined
          ? `${p.trailingPe}×`
          : p.forwardPe !== null
            ? `${p.forwardPe}× 参考`
            : "—"}
      </td>
      <td className="px-4 py-3 text-right text-ink-secondary">{fmtMult(p.evFcf)}</td>
    </tr>
  );
}

function PeerBenchmarksTable({
  ticker,
  sectorLabel,
  spyPrice,
  peers,
}: {
  ticker: string;
  sectorLabel: string;
  spyPrice: number | null;
  peers: readonly IndustryPeerRow[];
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
        <h3 className="text-sm font-semibold text-ink-primary">行业可比矩阵 · {sectorLabel}</h3>
        {spyPrice ? (
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            SPY {formatMoney(spyPrice, "USD", { maximumFractionDigits: 1 })}
          </span>
        ) : null}
      </div>
      {peers.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-ink-muted">
          暂未收录 {ticker} 的行业可比图谱，不以默认大盘科技股代替同业对照。
        </div>
      ) : (
        <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-hairline bg-canvas/45 text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">同业标的</th>
                <th className="px-3 py-2.5 text-right font-medium">现价</th>
                <th className="px-3 py-2.5 text-right font-medium">营收增速</th>
                <th className="px-3 py-2.5 text-right font-medium">毛利率</th>
                <th className="px-3 py-2.5 text-right font-medium">ROIC</th>
                <th className="px-3 py-2.5 text-right font-medium">P/E</th>
                <th className="px-4 py-2.5 text-right font-medium">EV/FCF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline font-figure tabular-nums">
              {peers.map((p) => (
                <PeerTableRow key={p.ticker} p={p} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function useMarketBenchmarks(ticker: string, initialPrice: number) {
  const [data, setData] = useState<MarketBenchmarkResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState({ ticker, price: initialPrice, nonce: 0 });
  const price = request.ticker === ticker ? request.price : null;
  const nonce = request.nonce;

  useEffect(() => {
    void nonce;
    const ctrl = new AbortController();
    setLoading(true);
    void kanonFetch(benchmarkRequestUrl(ticker, price), MarketBenchmarkResponseSchema, {
      headers: buildMarketHeaders(),
      signal: ctrl.signal,
    }).then((res) => {
      if (ctrl.signal.aborted) return;
      setError(res.ok ? null : res.error);
      if (res.ok) setData(res.data);
      setLoading(false);
    });
    return () => ctrl.abort();
  }, [ticker, price, nonce]);

  return {
    data,
    error,
    loading,
    retry: () => setRequest((r) => ({ ticker, price: r.price, nonce: r.nonce + 1 })),
    reprice: (next: number) => setRequest((r) => ({ ticker, price: next, nonce: r.nonce + 1 })),
  };
}

function BenchmarksUnavailable(p: { error: string | null; onRetry: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center text-sm text-ink-muted">
      <span>{p.error ?? "暂无行业可比与外部预期数据。"}</span>
      <Button variant="outline" size="xs" onClick={p.onRetry}>
        <IconRefresh size={13} stroke={1.5} />
        <span>重新加载</span>
      </Button>
    </Card>
  );
}

function StalePriceNote(p: {
  basis: number | null;
  current: number;
  currency?: string;
  onReprice: () => void;
}) {
  if (p.basis === null || !isBenchmarkPriceStale(p.basis, p.current)) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
      <span className="tabular-nums">
        估值区间与可比倍数按 {formatMoney(p.basis, p.currency)} 计算；当前价{" "}
        {formatMoney(p.current, p.currency)}
      </span>
      <Button variant="outline" size="xs" onClick={p.onReprice}>
        按当前价重算
      </Button>
    </div>
  );
}

function BenchmarksSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
        <div className="kanon-shimmer h-36 rounded-card border border-hairline" />
        <div className="kanon-shimmer h-36 rounded-card border border-hairline" />
      </div>
      <div className="kanon-shimmer h-44 rounded-card border border-hairline" />
    </div>
  );
}

export function MarketBenchmarksCard({
  thesisId,
  ticker,
  currency,
  currentPrice,
}: {
  thesisId?: string;
  ticker: string;
  currency?: string;
  currentPrice: number;
}) {
  const { data, error, loading, retry, reprice } = useMarketBenchmarks(ticker, currentPrice);
  if (loading && !data) return <BenchmarksSkeleton />;
  if (!data) return <BenchmarksUnavailable error={error} onRetry={retry} />;
  return (
    <div className="space-y-4">
      <StalePriceNote
        basis={data.basisPrice ?? null}
        current={currentPrice}
        currency={currency}
        onReprice={() => reprice(currentPrice)}
      />
      {error ? <p className="text-xs text-status-fail">{error}</p> : null}
      <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
        <ConsensusCard
          c={data.consensus}
          extrapolation={data.historicalExtrapolation}
          currency={currency}
        />
        <ValuationBandCard
          thesisId={thesisId}
          b={data.valuationBand}
          peerRange={data.peerMultipleRange}
        />
      </div>
      <PeerBenchmarksTable
        ticker={data.ticker}
        sectorLabel={data.sectorLabel}
        spyPrice={data.spyPrice}
        peers={data.peers}
      />
    </div>
  );
}
