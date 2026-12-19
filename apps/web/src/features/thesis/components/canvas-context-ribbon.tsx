"use client";

import {
  calculateImpliedExpectations,
  formatSummaryOdds,
  type MarketQuoteSnapshot,
  repriceValuationSummary,
  resolveThesisCurrency,
  type ThesisDetail,
} from "@kanon/core";
import {
  Badge,
  Button,
  cn,
  currencyPrefix,
  KANON_TRANSITION_FAST,
  Kbd,
  MarketSessionBadge,
  RollingNumber,
  Spinner,
} from "@kanon/ui";
import { IconCheck, IconSparkles } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import {
  describeSaveFailure,
  SAVE_FAILURE_LABEL,
  type SaveFailure,
} from "@/shared/lib/network/save-failure";

function RibbonPriceTelemetry({
  thesis,
  quote,
}: {
  thesis: ThesisDetail;
  quote: MarketQuoteSnapshot | null;
}) {
  const valuation = useMemo(
    () => repriceValuationSummary(thesis.valuation, quote?.effectivePrice),
    [thesis.valuation, quote?.effectivePrice],
  );
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  const live = valuation.currentPrice;
  const below15 = exp.isBelowHurdle15;
  const prefix = currencyPrefix(
    resolveThesisCurrency({ ticker: thesis.ticker, liveQuoteCurrency: quote?.currency }),
  );
  const ratioText = formatSummaryOdds(valuation);

  return (
    <div className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-xs tabular-nums">
      <span className="font-semibold text-ink-primary">{thesis.ticker}</span>
      {quote ? <MarketSessionBadge session={quote.sessionState} compact /> : null}
      <RollingNumber
        value={live}
        prefix={prefix}
        decimals={2}
        className="font-medium text-ink-primary"
      />
      <span className="inline-flex items-center gap-1 text-ink-muted">
        <span>→</span>
        <RollingNumber value={valuation.base.targetPrice} prefix={prefix} decimals={1} />
      </span>
      <Badge variant={below15 ? "pass" : "titanium"}>
        {below15 ? "买点内" : `赔率 ${ratioText}`}
      </Badge>
    </div>
  );
}

function SyncStatusLabel({
  status,
  failure,
  onRetry,
}: {
  status: Exclude<AutoSaveStatus, "idle">;
  failure: SaveFailure | null;
  onRetry: () => void;
}) {
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 text-ink-muted">
        <Spinner size="xs" decorative className="text-ink-muted" />
        <span>保存中</span>
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1 text-ink-muted">
        <IconCheck size={12} stroke={1.5} className="text-status-pass" />
        <span>已保存</span>
      </span>
    );
  }
  const failureText = describeSaveFailure(failure);
  return (
    <button
      type="button"
      onClick={onRetry}
      aria-label={failureText ? `${failureText}，点击重试保存` : "保存失败，点击重试保存"}
      className="cursor-pointer rounded-badge px-1.5 py-0.5 font-medium text-accent-coral transition-colors duration-150 hover:bg-accent-coral-soft"
    >
      {failure ? `${SAVE_FAILURE_LABEL[failure.reason]} · 重试` : "重试保存"}
    </button>
  );
}

function QuietSyncIndicator({
  status,
  failure,
  onRetry,
}: {
  status: AutoSaveStatus;
  failure: SaveFailure | null;
  onRetry: () => void;
}) {
  return (
    <span
      className={cn(
        "relative flex h-7 min-w-[72px] shrink-0 items-center justify-end pr-0.5",
        status === "idle" && "max-lg:hidden",
      )}
    >
      <AnimatePresence initial={false}>
        {status !== "idle" ? (
          <motion.span
            key={status}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={KANON_TRANSITION_FAST}
            className="absolute inset-0 flex items-center justify-end whitespace-nowrap text-xs"
          >
            <SyncStatusLabel status={status} failure={failure} onRetry={onRetry} />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}

export function CanvasContextRibbon({
  thesis,
  liveQuote,
  syncStatus = "idle",
  syncFailure = null,
  readOnly = false,
  onRetrySave,
  onOpenAgent,
}: {
  thesis: ThesisDetail;
  liveQuote: MarketQuoteSnapshot | null;
  syncStatus?: AutoSaveStatus;
  syncFailure?: SaveFailure | null;
  readOnly?: boolean;
  onRetrySave?: () => void;
  onOpenAgent: () => void;
}) {
  return (
    <div className="no-print kanon-glass-ribbon z-20 mb-6 lg:sticky lg:top-3 rounded-card border border-hairline">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5">
        <RibbonPriceTelemetry thesis={thesis} quote={liveQuote} />
        <div className="flex shrink-0 items-center gap-2">
          {readOnly ? (
            <Badge variant="titanium">只读</Badge>
          ) : (
            <QuietSyncIndicator
              status={syncStatus}
              failure={syncFailure}
              onRetry={onRetrySave ?? (() => undefined)}
            />
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={onOpenAgent}
            onPointerEnter={preloadAgentSheet}
            onFocus={preloadAgentSheet}
            className="hidden lg:inline-flex"
          >
            <IconSparkles size={13} stroke={1.5} className="text-accent-coral" />
            <span>IC Agent</span>
            <Kbd className="ml-0.5">⌘J</Kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}

function preloadAgentSheet() {
  void import("./agent-research-sheet");
}
