"use client";

import { checkScenarioMonotonicity, type SecAnnualFinancial, type valuationEps } from "@kanon/core";
import {
  formatMoney,
  formatTargetPrice,
  KANON_LENS_VARIANTS,
  useFirstPaintInitial,
} from "@kanon/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import type { useValuationDraft } from "../../lib/use-valuation-draft";
import { ScenarioCardsGrid } from "../scenario-cards-grid";
import { SensitivityMatrixCard } from "../sensitivity-matrix-card";
import { ValuationDriversPanel } from "../valuation-drivers-panel";
import { ValuationReverseDcfPanel } from "../valuation-reverse-dcf-panel";
import { InstitutionalModelsPanel } from "./institutional-models-panel";
import { MarketBenchmarksCard } from "./market-benchmarks-card";

export type ValuationLens = "scenarios" | "drivers" | "reverse" | "models" | "benchmarks";

export interface ValuationLensBodyProps {
  thesisId: string;
  ticker: string;
  sectorTag: string;
  currency: string;
  priceAsOf: string;
  lens: ValuationLens;
  epsRange: { min: number; max: number; step: number };
  secAnnuals: readonly SecAnnualFinancial[];
  earnings: ReturnType<typeof valuationEps>;
  d: ReturnType<typeof useValuationDraft>;
  onExpandCeiling: (eps: number) => void;
  onSwitchToScenarios: () => void;
  onGoToSec?: () => void;
}

function ScenariosCoreSection({
  epsRange,
  currency,
  d,
  onExpandCeiling,
}: {
  epsRange: { min: number; max: number; step: number };
  currency: string;
  d: ReturnType<typeof useValuationDraft>;
  onExpandCeiling: (eps: number) => void;
}) {
  const mono = checkScenarioMonotonicity({
    bearTarget: d.summary.bear.targetPrice,
    baseTarget: d.summary.base.targetPrice,
    bullTarget: d.summary.bull.targetPrice,
  });
  return (
    <>
      {!mono.isMonotonic && mono.warning ? (
        <div className="flex items-center gap-2 rounded-control border border-status-warn/40 bg-status-warn-soft px-4 py-2 text-xs text-status-warn">
          <IconAlertTriangle size={14} stroke={1.5} />
          <span>{mono.warning}</span>
        </div>
      ) : null}
      <ScenarioCardsGrid
        cases={d.cases}
        epsRange={epsRange}
        summary={d.summary}
        currency={currency}
        onPatch={d.patchCase}
      />
      <SensitivityMatrixCard
        matrix={d.matrix}
        currency={currency}
        onSelectBaseCell={(eps, peMultiple) => {
          onExpandCeiling(eps);
          d.patchCase("base", { eps, peMultiple });
          toast.success(`已锚定中性基准 EPS ${formatMoney(eps, currency)} × ${peMultiple}x`);
        }}
      />
    </>
  );
}

function applyEvAnchor(
  d: ReturnType<typeof useValuationDraft>,
  targets: { bear: number; base: number; bull: number },
  currency: string,
  onExpandCeiling: (eps: number) => void,
  onSwitchToScenarios: () => void,
) {
  if (
    !Number.isFinite(targets.bear) ||
    !Number.isFinite(targets.base) ||
    !Number.isFinite(targets.bull) ||
    targets.bear <= 0 ||
    targets.base <= 0 ||
    targets.bull <= 0
  ) {
    toast.error("目标价必须为正数，无法锚定三情景。");
    return;
  }
  const maxImplied = Math.max(
    targets.bear / Math.max(1, d.cases.bear.peMultiple),
    targets.base / Math.max(1, d.cases.base.peMultiple),
    targets.bull / Math.max(1, d.cases.bull.peMultiple),
  );
  onExpandCeiling(maxImplied);
  d.applyEvTargetPrices(targets);
  onSwitchToScenarios();
  toast.success(`已联动锚定三情景（中性 ${formatTargetPrice(targets.base, currency)}）`);
}

function renderModelOrBenchmarks(p: ValuationLensBodyProps) {
  const { thesisId, ticker, currency, lens, secAnnuals, d } = p;
  if (lens === "benchmarks") {
    return (
      <MarketBenchmarksCard
        thesisId={thesisId}
        ticker={ticker}
        currency={currency}
        currentPrice={d.currentPrice}
      />
    );
  }
  return (
    <InstitutionalModelsPanel
      key={thesisId}
      sectorTag={p.sectorTag}
      currency={currency}
      priceAsOf={p.priceAsOf}
      thesisId={thesisId}
      ticker={ticker}
      currentPrice={d.currentPrice}
      horizonYears={d.horizonYears}
      secAnnuals={secAnnuals}
      onFlushValuationDraft={d.store.save}
    />
  );
}

function renderLensPanel(p: ValuationLensBodyProps) {
  const { ticker, currency, lens, epsRange, secAnnuals, earnings, d } = p;
  if (lens === "benchmarks" || lens === "models") return renderModelOrBenchmarks(p);
  if (lens === "reverse") {
    return (
      <ValuationReverseDcfPanel
        summary={d.summary}
        annuals={secAnnuals}
        earnings={earnings}
        currency={currency}
      />
    );
  }
  if (lens === "scenarios") {
    return (
      <ScenariosCoreSection
        epsRange={epsRange}
        currency={currency}
        d={d}
        onExpandCeiling={p.onExpandCeiling}
      />
    );
  }
  return (
    <ValuationDriversPanel
      ticker={ticker}
      currency={currency}
      currentPrice={d.currentPrice}
      horizonYears={d.horizonYears}
      modelMode={d.modelMode}
      secAnnuals={secAnnuals}
      driverInputs={d.driverInputs}
      onPatchDrivers={d.patchDrivers}
      onApplyEvTargets={(t) =>
        applyEvAnchor(d, t, currency, p.onExpandCeiling, p.onSwitchToScenarios)
      }
      onGoToSec={p.onGoToSec}
    />
  );
}

export function ValuationLensBody(props: ValuationLensBodyProps) {
  const initial = useFirstPaintInitial(props.lens);
  return (
    <motion.div
      key={props.lens}
      variants={KANON_LENS_VARIANTS}
      initial={initial}
      animate="center"
      className="min-h-[420px] space-y-6"
    >
      {renderLensPanel(props)}
    </motion.div>
  );
}
