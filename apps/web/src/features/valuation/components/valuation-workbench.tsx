"use client";

import {
  extractHonestSecBase,
  isFinancialOrReitSector,
  resolveThesisCurrency,
  type SecAnnualFinancial,
  type ThesisDetail,
  type ValuationModelMode,
} from "@kanon/core";
import { SegmentedTabs, segmentedPanelProps } from "@kanon/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useMemo, useRef, useState } from "react";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import type { SaveOutcome } from "@/shared/lib/network/save-failure";
import { revealBelowFold } from "@/shared/lib/reveal-below-fold";
import {
  type CaseMap,
  useValuationDraft,
  type ValuationSavePayload,
} from "../lib/use-valuation-draft";
import { type ValuationLens, ValuationLensBody } from "./drivers/valuation-lens-body";
import { ExportLiveXlsxButton } from "./live-model-versions-card";
import { LiveOddsBanner } from "./odds/live-odds-banner";
import { computeStableEpsRange } from "./scenario-cards-grid";
import { ValuationControlsBar } from "./valuation-controls-bar";

export interface ValuationWorkbenchProps {
  thesis: ThesisDetail;
  secAnnuals?: readonly SecAnnualFinancial[];
  secReportingCurrency?: string | null;
  latestSecEps?: number | null;
  livePrice?: number | null;
  liveQuoteCurrency?: string | null;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
  onSave: (payload: ValuationSavePayload) => Promise<SaveOutcome>;
  onGoToSec?: () => void;
}

const VALUATION_LENS_ITEMS: ReadonlyArray<{ id: ValuationLens; label: string }> = [
  { id: "scenarios", label: "情景" },
  { id: "drivers", label: "驱动" },
  { id: "reverse", label: "反向 DCF" },
  { id: "models", label: "模型" },
  { id: "benchmarks", label: "同业" },
];

function ValuationHeaderBar({
  lens,
  onLens,
  thesisId,
  ticker,
  inapplicableSector,
  hasCompleteSecBase,
}: {
  thesisId: string;
  ticker: string;
  inapplicableSector: boolean;
  hasCompleteSecBase: boolean;
  lens: ValuationLens;
  onLens: (next: ValuationLens) => void;
}) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <h1 className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
          三情景估值与赔率
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedTabs
            ariaLabel="估值视图"
            layoutId="valuation-lens-tabs"
            value={lens}
            onChange={onLens}
            items={VALUATION_LENS_ITEMS}
          />
          <ExportLiveXlsxButton
            thesisId={thesisId}
            ticker={ticker}
            inapplicableSector={inapplicableSector}
            hasCompleteSecBase={hasCompleteSecBase}
          />
        </div>
      </header>
      {inapplicableSector && (
        <div
          role="status"
          className="rounded-control border border-status-warn/40 bg-status-warn-soft px-4 py-3 text-xs text-status-warn"
        >
          当前模板不适用（金融/REIT）：银行、保险、券商与 REIT 标的资本结构不同于非金融企业，标准
          FCFF 折现模型已停用，请改用 P/B-ROE、内含价值或 FFO/AFFO 框架。
        </div>
      )}
    </>
  );
}

function useStableEpsBounds(
  initialCases: CaseMap,
  latestSecEps: number | null,
  currentPrice: number,
) {
  const [pinnedCases] = useState<CaseMap>(() => initialCases);
  const [ceiling, setCeiling] = useState(0);
  const epsRange = useMemo(
    () =>
      computeStableEpsRange({
        latestSecEps,
        currentPrice,
        initialCases: pinnedCases,
        committedCeiling: ceiling,
      }),
    [latestSecEps, currentPrice, pinnedCases, ceiling],
  );
  return { epsRange, expandCeiling: (eps: number) => setCeiling((prev) => Math.max(eps, prev)) };
}

function ValuationIssuesNotice({ issues }: { issues: ReadonlyArray<{ message: string }> }) {
  if (issues.length === 0) return null;
  return (
    <div className="flex items-start gap-2 rounded-control border border-status-warn/40 bg-status-warn-soft px-4 py-2.5 text-xs text-status-warn">
      <IconAlertTriangle size={14} stroke={1.5} className="mt-0.5 shrink-0" />
      <span>
        估值输入待完善（当前为受限预览，不会写入伪造值）：
        {issues.map((i) => i.message).join(" ")}
      </span>
    </div>
  );
}

function useWorkbench(props: ValuationWorkbenchProps) {
  const { thesis, secAnnuals = [], latestSecEps = null, onSyncChange, onSave } = props;
  const d = useValuationDraft({ thesis, onSyncChange, onSave });
  const inapplicableSector = isFinancialOrReitSector(thesis.sectorTag);
  const hasCompleteSecBase = Boolean(extractHonestSecBase(secAnnuals)?.balanceSheetComplete);
  const [lens, setLens] = useState<ValuationLens>("scenarios");
  const { epsRange, expandCeiling } = useStableEpsBounds(
    d.cases,
    latestSecEps,
    thesis.currentPrice,
  );
  const handleModelMode = (mode: ValuationModelMode) => {
    d.setModelMode(mode);
    setLens(mode === "pe" ? "scenarios" : "drivers");
  };
  const issues =
    d.validationIssues.length > 0 ? d.validationIssues : (thesis.valuationInputIssues ?? []);
  const currency = resolveThesisCurrency({
    ticker: thesis.ticker,
    liveQuoteCurrency: props.liveQuoteCurrency,
    secReportingCurrency: props.secReportingCurrency,
  });
  const setPrice = (currentPrice: number) =>
    d.store.setDraft((prev) => ({ ...prev, currentPrice }));
  const setHorizon = (horizonYears: number) =>
    d.store.setDraft((prev) => ({ ...prev, horizonYears }));
  return {
    thesis,
    d,
    currency,
    secAnnuals,
    latestSecEps,
    inapplicableSector,
    hasCompleteSecBase,
    lens,
    setLens,
    epsRange,
    expandCeiling,
    handleModelMode,
    issues,
    setPrice,
    setHorizon,
  };
}

function WorkbenchControls({
  wb,
  livePrice,
}: {
  wb: ReturnType<typeof useWorkbench>;
  livePrice?: number | null;
}) {
  return (
    <ValuationControlsBar
      currency={wb.currency}
      latestSecEps={wb.latestSecEps}
      currentPrice={wb.d.currentPrice}
      livePrice={livePrice}
      horizonYears={wb.d.horizonYears}
      activePreset={wb.d.activePreset}
      modelMode={wb.d.modelMode}
      bearProb={wb.d.cases.bear.probability}
      baseProb={wb.d.cases.base.probability}
      bullProb={wb.d.cases.bull.probability}
      onPrice={wb.setPrice}
      onHorizon={wb.setHorizon}
      onApplyPreset={wb.d.applyPreset}
      onCustomProb={wb.d.applyProbabilities}
      onModelMode={wb.handleModelMode}
    />
  );
}

export function ValuationWorkbench(props: ValuationWorkbenchProps) {
  const wb = useWorkbench(props);
  const { thesis, d, currency, secAnnuals, latestSecEps, lens, setLens } = wb;
  const bodyRef = useRef<HTMLDivElement>(null);
  const selectLens = (next: ValuationLens) => {
    setLens(next);
    requestAnimationFrame(() => revealBelowFold(bodyRef.current));
  };
  return (
    <div className="space-y-6">
      <ValuationHeaderBar
        lens={lens}
        onLens={selectLens}
        thesisId={thesis.id}
        ticker={thesis.ticker}
        inapplicableSector={wb.inapplicableSector}
        hasCompleteSecBase={wb.hasCompleteSecBase}
      />
      <ValuationIssuesNotice issues={wb.issues} />
      <LiveOddsBanner
        thesisId={thesis.id}
        summary={d.summary}
        trailingEps={latestSecEps}
        currency={currency}
      />
      <WorkbenchControls wb={wb} livePrice={props.livePrice} />
      <div
        {...segmentedPanelProps("valuation-lens-tabs", lens)}
        ref={bodyRef}
        className="scroll-mt-24"
      >
        <ValuationLensBody
          {...{ lens, secAnnuals, latestSecEps, d, currency }}
          epsRange={wb.epsRange}
          sectorTag={thesis.sectorTag}
          priceAsOf={thesis.updatedAt.slice(0, 10)}
          thesisId={thesis.id}
          ticker={thesis.ticker}
          onExpandCeiling={wb.expandCeiling}
          onSwitchToScenarios={() => setLens("scenarios")}
          onGoToSec={props.onGoToSec}
        />
      </div>
    </div>
  );
}
