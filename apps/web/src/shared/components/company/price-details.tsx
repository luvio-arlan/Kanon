"use client";

import {
  effectiveQuoteBasis,
  formatPct,
  MARKET_PROVIDER_LICENSES,
  type MarketQuoteSnapshot,
  resolveQuoteTimes,
  resolveThesisCurrency,
  resolveUsableQuote,
} from "@kanon/core";
import { cn, formatQuotePrice, ProvenancePopover } from "@kanon/ui";

import { quoteClock } from "@/shared/lib/fetch-market-quotes";
export interface PriceDetailsProps {
  ticker: string;
  referencePrice: number;
  referencePriceSetAt?: string;
  quote?: MarketQuoteSnapshot | null;
  showChange?: boolean;
  className?: string;
}

function displayTime(iso?: string) {
  return quoteClock(iso, true) ?? "— 来源未提供";
}

function quoteChange(value: number) {
  return formatPct(value, 2, { signed: true });
}

function detailRows(
  reference: number,
  currency: string,
  quote?: MarketQuoteSnapshot,
  savedAt?: string,
) {
  const saved = { label: "档案参考价", value: formatQuotePrice(reference, currency) };
  const recorded = { label: "参考价记录时间", value: quoteClock(savedAt, true) ?? "— 未记录" };
  if (!quote) return [saved, recorded, { label: "行情来源", value: "— 暂无匹配的行情" }];
  const basis = effectiveQuoteBasis(quote);
  const { quoteAsOf, retrievedAt } = resolveQuoteTimes(quote);
  const meta = MARKET_PROVIDER_LICENSES[quote.source];
  return [
    { label: basis.label, value: formatQuotePrice(quote.effectivePrice, currency) },
    {
      label: basis.baseLabel,
      value: basis.baseline === null ? "— 缺少基准" : formatQuotePrice(basis.baseline, currency),
    },
    {
      label: "相对变动",
      value: basis.changePct === null ? "— 未提供可比涨跌幅" : quoteChange(basis.changePct),
    },
    saved,
    recorded,
    { label: "行情来源", value: meta.displayName },
    {
      label: "报价时间",
      value: displayTime(quoteAsOf ?? undefined),
    },
    { label: "抓取时间", value: displayTime(retrievedAt) },
  ];
}

function PriceChange({ quote }: { quote: MarketQuoteSnapshot }) {
  const { kind, changePct } = effectiveQuoteBasis(quote);
  if (changePct === null) return null;
  const tag = kind === "pre" ? "盘前 " : kind === "post" ? "盘后 " : "";
  const tone = changePct < 0 ? "text-status-fail" : "text-status-pass";
  return (
    <span className={Math.abs(changePct) < 0.05 ? "text-ink-muted" : tone}>
      {tag}
      {quoteChange(changePct)}
    </span>
  );
}

export function PriceDetails({
  ticker,
  referencePrice,
  referencePriceSetAt,
  quote: raw,
  showChange,
  className,
}: PriceDetailsProps) {
  const quote = resolveUsableQuote(ticker, raw);
  const currency = resolveThesisCurrency({ ticker, liveQuoteCurrency: quote?.currency });
  const price = quote?.effectivePrice ?? referencePrice;
  const note = quote
    ? `变动按上方两笔价格计算。重算估值时保留档案参考价。${quote.source === "yahoo" ? "非官方行情，仅供研究参考。" : "数据使用以订阅条款为准。"}`
    : "当前采用已保存的参考价。行情恢复后，估值会按最新可用报价重新计算。";
  return (
    <ProvenancePopover
      sourceLabel={`${ticker} · 估值用价`}
      triggerLabel={`查看 ${ticker} 估值用价`}
      rows={detailRows(referencePrice, currency, quote, referencePriceSetAt)}
      note={note}
      className={cn("relative z-10 gap-1.5 whitespace-nowrap font-figure tabular-nums", className)}
    >
      {!quote ? <span className="font-sans text-xs text-ink-muted">参考</span> : null}
      <span className="underline decoration-strong/70 decoration-dotted underline-offset-4">
        {formatQuotePrice(price, currency)}
      </span>
      {showChange && quote ? <PriceChange quote={quote} /> : null}
    </ProvenancePopover>
  );
}
