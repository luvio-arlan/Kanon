"use client";

import {
  calculateImpliedExpectations,
  formatSummaryOdds,
  isUntouchedScenarioSet,
  type MarketQuoteSnapshot,
  repriceValuationSummary,
  resolveThesisCurrency,
  shortCompanyName,
  type ThesisDetail,
} from "@kanon/core";
import {
  AgentStaves,
  Badge,
  Button,
  currencyPrefix,
  Kbd,
  RollingNumber,
  RoomPart,
  Tooltip,
  targetPriceDecimals,
} from "@kanon/ui";
import { IconArrowRight, IconFocus2 } from "@tabler/icons-react";
import { useMemo } from "react";
import {
  CompanyIdentityMark,
  CompanyIdentityName,
} from "@/shared/components/company/company-identity";
import { PriceDetails } from "@/shared/components/company/price-details";
import { QuoteSessionBadge } from "@/shared/components/company/quote-session-badge";
import { oddsBadgeVariant } from "@/shared/components/odds-tone";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import type { SaveFailure } from "@/shared/lib/network/save-failure";
import { QuietSyncIndicator } from "./canvas/quiet-sync-indicator";

function RibbonOutlook({
  valuation,
  prefix,
}: {
  valuation: ThesisDetail["valuation"];
  prefix: string;
}) {
  const exp = useMemo(() => calculateImpliedExpectations({ summary: valuation }), [valuation]);
  const inBuyZone = exp.isBelowHurdle15;
  const tone = inBuyZone ? "pass" : oddsBadgeVariant(valuation);
  return (
    <span className="inline-flex items-center gap-3 lg:group-data-[nav=open]/workbench:hidden">
      <span className="inline-flex items-center gap-1 text-ink-muted">
        <IconArrowRight size={13} stroke={1.5} aria-hidden="true" />
        <span className="sr-only">中性目标</span>
        <RollingNumber
          value={valuation.base.targetPrice}
          prefix={prefix}
          decimals={targetPriceDecimals(valuation.base.targetPrice)}
        />
      </span>
      <Badge key={tone} variant={tone}>
        {inBuyZone ? "买点内" : `赔率 ${formatSummaryOdds(valuation, { explainMissing: true })}`}
      </Badge>
    </span>
  );
}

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
  const prefix = currencyPrefix(
    resolveThesisCurrency({ ticker: thesis.ticker, liveQuoteCurrency: quote?.currency }),
  );

  return (
    <div className="flex shrink-0 items-center gap-3 whitespace-nowrap font-figure text-sm tabular-nums">
      <CompanyIdentityMark
        thesisId={thesis.id}
        ticker={thesis.ticker}
        size={28}
        className="hidden @3xl:inline-flex"
      />
      <CompanyIdentityName
        thesisId={thesis.id}
        className="hidden font-sans text-base font-semibold tracking-[-0.015em] text-ink-primary @3xl:inline"
      >
        {shortCompanyName(thesis.companyName)}
      </CompanyIdentityName>
      <span className="text-ink-muted">{thesis.ticker}</span>
      {quote ? <QuoteSessionBadge ticker={thesis.ticker} session={quote.sessionState} /> : null}
      <PriceDetails
        ticker={thesis.ticker}
        referencePrice={thesis.currentPrice}
        referencePriceSetAt={thesis.referencePriceSetAt}
        quote={quote}
        className="font-medium text-ink-primary"
      />
      {isUntouchedScenarioSet(valuation) ? null : (
        <RibbonOutlook valuation={valuation} prefix={prefix} />
      )}
    </div>
  );
}

function FocusButton({ onClick }: { onClick: () => void }) {
  return (
    <Tooltip content="专注阅读 (F)">
      <Button
        variant="ghost"
        size="icon"
        aria-label="专注阅读 (F)"
        onClick={onClick}
        className="hidden lg:inline-flex"
      >
        <IconFocus2 size={17} stroke={1.5} />
      </Button>
    </Tooltip>
  );
}

function OpenAgentButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="primary"
      size="sm"
      onClick={onClick}
      onPointerEnter={preloadAgentPanel}
      onFocus={preloadAgentPanel}
      aria-label="打开投研 Agent"
      className="hidden lg:inline-flex"
    >
      <AgentStaves size={17} tone="inverse" />
      <span>Agent</span>
      <Kbd className="ml-0.5 border-ink-inverse/20 bg-transparent text-ink-inverse/80">⌘J</Kbd>
    </Button>
  );
}

export function CanvasContextRibbon({
  thesis,
  liveQuote,
  syncStatus = "idle",
  syncFailure = null,
  readOnly = false,
  agentDocked = false,
  onRetrySave,
  onToggleFocus,
  onOpenAgent,
}: {
  thesis: ThesisDetail;
  liveQuote: MarketQuoteSnapshot | null;
  syncStatus?: AutoSaveStatus;
  syncFailure?: SaveFailure | null;
  readOnly?: boolean;
  agentDocked?: boolean;
  onRetrySave?: () => void;
  onToggleFocus: () => void;
  onOpenAgent: () => void;
}) {
  return (
    <RoomPart name="ribbon">
      <div
        data-room-part="ribbon"
        className="no-print kanon-glass-ribbon z-20 border-b border-hairline @3xl:sticky @3xl:top-0"
      >
        <div className="mx-auto flex min-h-16 w-full max-w-[1480px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-2.5 sm:px-8 lg:px-12">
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
            <FocusButton onClick={onToggleFocus} />
            {agentDocked ? null : <OpenAgentButton onClick={onOpenAgent} />}
          </div>
        </div>
      </div>
    </RoomPart>
  );
}

function preloadAgentPanel() {
  void import("./agent/dock/agent-panel");
}
