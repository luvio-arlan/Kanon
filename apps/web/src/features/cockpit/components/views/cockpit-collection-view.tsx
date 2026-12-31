"use client";

import type { calculatePortfolioAnalytics, PortfolioDiagnosis } from "@kanon/core";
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
        onMissingQuote={ui.requestPrice}
        onNewThesis={() => ui.setModal("create", true)}
        onCreated={ext.onCreated}
      />
    );
  }
  if (ui.viewMode === "table") {
    return (
      <PortfolioComparisonTable
        theses={ui.matrix.ordered}
        focusedIndex={ui.selectedIndex}
        sort={ui.matrix.sort}
        quotes={market.quotes}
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
  return <div className="min-h-[340px]">{renderCollectionBody(p)}</div>;
}
