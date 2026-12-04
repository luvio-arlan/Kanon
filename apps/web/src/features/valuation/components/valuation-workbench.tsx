"use client";

import {
  extractHonestSecBase,
  isFinancialOrReitSector,
  type SecAnnualFinancial,
  type ThesisDetail,
  type ValuationModelMode,
} from "@kanon/core";
import { Button, SegmentedTabs } from "@kanon/ui";
import { IconAlertTriangle, IconFileSpreadsheet } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import {
  type CaseMap,
  useValuationDraft,
  type ValuationSavePayload,
} from "../lib/use-valuation-draft";
import { type ValuationLens, ValuationLensBody } from "./drivers/valuation-lens-body";
import { LiveOddsBanner } from "./live-odds-banner";
import { computeStableEpsRange } from "./scenario-cards-grid";
import { ValuationControlsBar } from "./valuation-controls-bar";

export interface ValuationWorkbenchProps {
  thesis: ThesisDetail;
  reportingCurrency?: string;
  secAnnuals?: readonly SecAnnualFinancial[];
  latestSecEps?: number | null;
  onSyncChange?: (status: AutoSaveStatus, flush: (() => Promise<void>) | null) => void;
  onSave: (payload: ValuationSavePayload) => Promise<boolean>;
  onGoToSec?: () => void;
}

const VALUATION_LENS_ITEMS: ReadonlyArray<{ id: ValuationLens; label: string }> = [
  { id: "scenarios", label: "情景" },
  { id: "drivers", label: "驱动" },
  { id: "reverse", label: "反向 DCF" },
  { id: "models", label: "模型" },
  { id: "benchmarks", label: "同业" },
];

function getExportDisabledHint(inapplicableSector: boolean, hasCompleteSecBase: boolean) {
  if (inapplicableSector) return "当前标的为金融/REIT，标准非金融 FCFF 模板不适用";
  if (!hasCompleteSecBase) return "缺少 SEC 现金或有息负债基数，暂不可导出活公式 Excel";
  return undefined;
}

function ValuationHeaderBar({
  lens,
  onLens,
  thesisId,
  inapplicableSector,
  hasCompleteSecBase,
}: {
  thesisId: string;
  inapplicableSector: boolean;
  hasCompleteSecBase: boolean;
  lens: ValuationLens;
  onLens: (next: ValuationLens) => void;
}) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink-primary">
          三情景估值与赔率
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedTabs
            layoutId="valuation-lens-tabs"
            value={lens}
            onChange={onLens}
            items={VALUATION_LENS_ITEMS}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={inapplicableSector || !hasCompleteSecBase}
            title={getExportDisabledHint(inapplicableSector, hasCompleteSecBase)}
            onClick={() => window.location.assign(`/api/export/thesis/${thesisId}?format=xlsx`)}
          >
            <IconFileSpreadsheet size={14} stroke={1.5} />
            <span>导出活公式 Excel</span>
          </Button>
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
  return {
    thesis,
    d,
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
  };
}

export function ValuationWorkbench(props: ValuationWorkbenchProps) {
  const {
    thesis,
    d,
    secAnnuals,
    latestSecEps,
    lens,
    setLens,
    epsRange,
    expandCeiling,
    handleModelMode,
    issues,
    ...availability
  } = useWorkbench(props);
  return (
    <div className="space-y-6">
      <ValuationHeaderBar lens={lens} onLens={setLens} thesisId={thesis.id} {...availability} />
      <ValuationIssuesNotice issues={issues} />
      <LiveOddsBanner thesisId={thesis.id} summary={d.summary} trailingEps={latestSecEps} />
      <ValuationControlsBar
        currentPrice={d.currentPrice}
        horizonYears={d.horizonYears}
        latestSecEps={latestSecEps}
        activePreset={d.activePreset}
        modelMode={d.modelMode}
        bearProb={d.cases.bear.probability}
        baseProb={d.cases.base.probability}
        bullProb={d.cases.bull.probability}
        onPrice={(currentPrice) => d.store.setDraft((prev) => ({ ...prev, currentPrice }))}
        onHorizon={(horizonYears) => d.store.setDraft((prev) => ({ ...prev, horizonYears }))}
        onApplyPreset={d.applyPreset}
        onCustomProb={d.applyProbabilities}
        onModelMode={handleModelMode}
      />
      <ValuationLensBody
        {...{ lens, epsRange, secAnnuals, latestSecEps, d }}
        sectorTag={thesis.sectorTag}
        currency={props.reportingCurrency ?? "USD"}
        priceAsOf={thesis.updatedAt.slice(0, 10)}
        thesisId={thesis.id}
        ticker={thesis.ticker}
        onExpandCeiling={expandCeiling}
        onSwitchToScenarios={() => setLens("scenarios")}
        onGoToSec={props.onGoToSec}
      />
    </div>
  );
}
