"use client";

import { type AgentPriceEvidence, formatPct, MARKET_PROVIDER_LICENSES } from "@kanon/core";
import { formatQuotePrice, ProvenancePopover } from "@kanon/ui";
import { quoteClock } from "@/shared/lib/fetch-market-quotes";

const STALE_PRICE_DRIFT = 0.1;
function priceDetail(p: AgentPriceEvidence) {
  const saved = { label: "档案参考价", value: formatQuotePrice(p.referencePrice, p.currency) };
  const recorded = {
    label: "参考价记录时间",
    value: quoteClock(p.referencePriceSetAt, true) ?? "— 未记录",
  };
  if (p.source === "reference")
    return [saved, recorded, { label: "行情来源", value: "— 未取得匹配的报价" }];
  return [
    { label: p.label, value: formatQuotePrice(p.currentPrice, p.currency) },
    saved,
    recorded,
    { label: "行情来源", value: MARKET_PROVIDER_LICENSES[p.source].displayName },
    { label: "报价时间", value: quoteClock(p.quoteAsOf, true) ?? "— 来源未提供" },
    { label: "抓取时间", value: quoteClock(p.retrievedAt, true) ?? "— 未记录" },
  ];
}
function StalePrice({
  basis,
  livePrice,
  currency,
}: {
  basis: number;
  livePrice?: number;
  currency: string;
}) {
  const drift = livePrice && livePrice > 0 ? (livePrice - basis) / basis : 0;
  if (!livePrice || Math.abs(drift) < STALE_PRICE_DRIFT) return null;
  return (
    <p className="mt-1 text-xs leading-relaxed text-status-warn">
      最新报价 {formatQuotePrice(livePrice, currency)}（
      {formatPct(drift * 100, 1, { signed: true })}）。价格已明显变动，建议重新审计赔率和安全边际。
    </p>
  );
}

export function AgentPrice({
  evidence: p,
  origin,
  livePrice,
}: {
  evidence: AgentPriceEvidence;
  origin: "问答" | "审计";
  livePrice?: number;
}) {
  const saved = p.source === "reference";
  const time = quoteClock(p.quoteAsOf ?? p.retrievedAt, true);
  return (
    <div className="mt-2 text-xs text-ink-muted">
      <ProvenancePopover
        sourceLabel={`本次${origin}用价`}
        triggerLabel={`查看本次${origin}用价，${p.label} ${formatQuotePrice(p.currentPrice, p.currency)}`}
        rows={priceDetail(p)}
        note={
          saved
            ? "本次估值采用保存的参考价。获取行情后可重新测算。"
            : "价格为回答生成时取得的快照。后续报价更新不会改写这份记录。"
        }
        className="max-w-full flex-wrap gap-x-1.5 gap-y-0.5 text-left leading-relaxed text-ink-muted"
      >
        <span className="font-figure tabular-nums underline decoration-strong/70 decoration-dotted underline-offset-4">
          {p.label} {formatQuotePrice(p.currentPrice, p.currency)}
        </span>
        {time ? (
          <span className="tabular-nums">
            {p.quoteAsOf ? "报价" : "抓取"} {time}
          </span>
        ) : null}
      </ProvenancePopover>
      <StalePrice basis={p.currentPrice} livePrice={livePrice} currency={p.currency} />
    </div>
  );
}

export function ArchivedPrice({
  basis,
  livePrice,
  currency = "USD",
}: {
  basis: number;
  livePrice?: number;
  currency?: string;
}) {
  return (
    <div className="mt-2 font-figure text-xs tabular-nums text-ink-muted">
      审计时价格 {formatQuotePrice(basis, currency)}
      <StalePrice basis={basis} livePrice={livePrice} currency={currency} />
    </div>
  );
}
