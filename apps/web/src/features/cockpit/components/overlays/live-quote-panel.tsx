"use client";

import type { MarketQuoteSnapshot, ThesisDetail } from "@kanon/core";
import { effectiveQuoteBasis, formatPrice2 } from "@kanon/core";
import { Button, formatMoney, formatQuotePrice, Input, RangePositionBar } from "@kanon/ui";
import { IconCheck } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { QuoteSessionBadge } from "@/shared/components/company/quote-session-badge";
import { quoteStamp } from "@/shared/lib/fetch-market-quotes";
import { numberFieldValue } from "@/shared/lib/input-values";
import { apiCalibratePriceAnchor } from "../../lib/cockpit-api";

function useQuickCalibrate(thesis: ThesisDetail, onUpdated: (updated: ThesisDetail) => void) {
  const [priceText, setPriceText] = useState(formatPrice2(thesis.currentPrice));
  const [saving, setSaving] = useState(false);
  useEffect(() => setPriceText(formatPrice2(thesis.currentPrice)), [thesis.currentPrice]);
  const numeric = numberFieldValue(priceText);
  const canCalibrate =
    !saving &&
    Number.isFinite(numeric) &&
    numeric >= 0.01 &&
    formatPrice2(numeric) !== formatPrice2(thesis.currentPrice);
  async function submit() {
    if (!canCalibrate) return;
    setSaving(true);
    const updated = await apiCalibratePriceAnchor(thesis.id, thesis.updatedAt, numeric).finally(
      () => setSaving(false),
    );
    if (updated) onUpdated(updated);
  }
  return { priceText, setPriceText, saving, canCalibrate, submit };
}

export function QuickPriceCalibrator(p: {
  thesis: ThesisDetail;
  onUpdated: (updated: ThesisDetail) => void;
}) {
  const cal = useQuickCalibrate(p.thesis, p.onUpdated);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void cal.submit();
      }}
      className="kanon-surface-specular flex flex-wrap items-center justify-between gap-3 rounded-panel border border-hairline bg-surface p-4"
    >
      <span className="text-xs font-semibold text-ink-primary">快速校准参考价</span>
      <div className="flex items-center gap-2">
        <Input
          type="text"
          inputMode="decimal"
          min={0.01}
          step={0.01}
          value={cal.priceText}
          onChange={(e) => cal.setPriceText(e.target.value)}
          aria-label="校准当前参考价"
          className="h-9 w-24 font-figure text-xs tabular-nums"
        />
        <Button
          type="submit"
          variant="titanium"
          size="sm"
          loading={cal.saving}
          disabled={!cal.canCalibrate}
        >
          {!cal.saving ? <IconCheck size={14} stroke={1.5} /> : null}
          <span>校准</span>
        </Button>
      </div>
    </form>
  );
}

export function LiveQuoteSnapshotPanel({ quote }: { quote?: MarketQuoteSnapshot }) {
  if (!quote) return null;
  return (
    <div className="space-y-2 rounded-panel border border-hairline bg-surface p-3.5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QuoteSessionBadge ticker={quote.ticker} session={quote.sessionState} />
          <span className="font-mono text-xs text-ink-muted uppercase">{quote.source}</span>
        </div>
        <span className="font-figure text-sm font-semibold text-ink-primary tabular-nums">
          {effectiveQuoteBasis(quote).label}{" "}
          {formatQuotePrice(quote.effectivePrice, quote.currency)}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 font-figure text-xs text-ink-secondary tabular-nums">
        <span>{quoteStamp(quote)}</span>
        <span>常规 {formatQuotePrice(quote.regularPrice, quote.currency ?? "USD")}</span>
        {quote.preMarketPrice !== null ? (
          <span>盘前 {formatMoney(quote.preMarketPrice, quote.currency ?? "USD")}</span>
        ) : null}
        {quote.postMarketPrice !== null ? (
          <span>盘后 {formatMoney(quote.postMarketPrice, quote.currency ?? "USD")}</span>
        ) : null}
      </div>
      {quote.fiftyTwoWeekPositionPct !== null && quote.fiftyTwoWeekLow && quote.fiftyTwoWeekHigh ? (
        <RangePositionBar
          tone="ink"
          positionPct={quote.fiftyTwoWeekPositionPct}
          lowLabel={`52W ${formatMoney(quote.fiftyTwoWeekLow, quote.currency ?? "USD", { maximumFractionDigits: 0 })}`}
          highLabel={formatMoney(quote.fiftyTwoWeekHigh, quote.currency ?? "USD", {
            maximumFractionDigits: 0,
          })}
        />
      ) : null}
    </div>
  );
}
