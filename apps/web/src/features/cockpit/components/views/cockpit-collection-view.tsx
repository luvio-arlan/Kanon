"use client";

import type { calculatePortfolioAnalytics, PortfolioDiagnosis } from "@kanon/core";
import { KANON_TRANSITION_FAST } from "@kanon/ui";
import { motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import type { useCockpitState } from "../../lib/cockpit-state";
import type { LiveMarketQuotesState } from "../../lib/use-live-market-quotes";
import type { usePortfolioOverlayState } from "../../lib/use-portfolio-overlays";
import { CockpitEmptyState } from "../cockpit-empty-state";
import { ReviewQueue } from "../score/review-queue";
import { ScoreView } from "../score/score-view";

const ViewSkeleton = () => (
  <div
    aria-hidden="true"
    className="kanon-shimmer h-72 w-full rounded-card border border-hairline"
  />
);
const CatalystCalendarBoard = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.CatalystCalendarBoard),
  { ssr: false, loading: ViewSkeleton },
);
const PeerExpectationsMatrix = dynamic(
  () => import("@/features/portfolio/public-sheets").then((m) => m.PeerExpectationsMatrix),
  { ssr: false, loading: ViewSkeleton },
);
const PortfolioComparisonTable = dynamic(
  () => import("../portfolio-comparison-table").then((m) => m.PortfolioComparisonTable),
  { ssr: false, loading: ViewSkeleton },
);

export interface CockpitStageProps {
  ui: ReturnType<typeof useCockpitState>;
  ext: ReturnType<typeof usePortfolioOverlayState>;
  market: LiveMarketQuotesState;
  analytics: ReturnType<typeof calculatePortfolioAnalytics>;
  diagnosis: PortfolioDiagnosis;
  onOpenMarketSettings: () => void;
}

function renderCollectionBody({ ui, ext, market, analytics, diagnosis }: CockpitStageProps) {
  const activeTheses = ui.theses.filter((t) => t.status !== "archived_veto");
  const searched = ui.query.trim() ? ui.visibleTheses : activeTheses;
  if (ui.viewMode === "catalysts") return <CatalystCalendarBoard theses={searched} />;
  if (ui.viewMode === "comps") {
    return <PeerExpectationsMatrix theses={searched} liveQuotes={market.quotes} />;
  }
  if (ui.visibleTheses.length === 0) {
    return (
      <CockpitEmptyState
        filter={ui.filter}
        query={ui.query}
        totalActiveCount={analytics.activeCount}
        onResetFilters={ui.resetFilters}
        onNewThesis={() => ui.setModal("create", true)}
        onCreated={ext.onCreated}
      />
    );
  }
  if (ui.viewMode === "table") {
    return (
      <PortfolioComparisonTable
        theses={ui.visibleTheses}
        selectedIds={ext.compareIds}
        onToggleCompare={ext.toggleCompare}
        onOpenCompare={() => ext.setCompareOpen(true)}
        onQuickInspect={ui.setPreviewThesis}
      />
    );
  }
  return (
    <>
      <ScoreView
        theses={ui.visibleTheses}
        quotes={market.quotes}
        diagnosis={diagnosis}
        selectedIndex={ui.selectedIndex}
        onQuickInspect={ui.setPreviewThesis}
      />
      {ui.filter === "all" && !ui.query.trim() ? <ReviewQueue queue={diagnosis.queue} /> : null}
    </>
  );
}

export function ThesisCollectionView(p: CockpitStageProps) {
  const reducedMotion = useReducedMotion();
  const emptyTag = p.ui.visibleTheses.length === 0 ? "empty" : "list";
  const key =
    p.ui.viewMode === "table" ? `table:${emptyTag}` : `${p.ui.viewMode}:${p.ui.filter}:${emptyTag}`;
  return (
    <div className="min-h-[340px]">
      <motion.div
        key={key}
        initial={reducedMotion ? false : { opacity: 0.78 }}
        animate={{ opacity: 1 }}
        transition={KANON_TRANSITION_FAST}
      >
        {renderCollectionBody(p)}
      </motion.div>
    </div>
  );
}
