"use client";

import type { calculatePortfolioAnalytics } from "@kanon/core";
import { cn, KANON_FADE_UP_ITEM, KANON_STAGGER_CONTAINER, KANON_TRANSITION_FAST } from "@kanon/ui";
import { motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import type { useCockpitState } from "../../lib/cockpit-state";
import type { LiveMarketQuotesState } from "../../lib/use-live-market-quotes";
import type { usePortfolioOverlayState } from "../../lib/use-portfolio-overlays";
import { CockpitEmptyState } from "../cockpit-empty-state";
import { ThesisBentoCard } from "../thesis-bento-card";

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
  onOpenMarketSettings: () => void;
}

function ThesisCardsGrid({ ui, market }: Pick<CockpitStageProps, "ui" | "market">) {
  const gridRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ui.selectedIndex < 0) return;
    const card = gridRef.current?.children[ui.selectedIndex];
    if (card instanceof HTMLElement) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [ui.selectedIndex]);
  return (
    <motion.section
      ref={gridRef}
      aria-label="跟踪标的列表"
      variants={KANON_STAGGER_CONTAINER}
      initial={false}
      animate="visible"
      className="grid grid-cols-1 items-stretch gap-x-5 gap-y-0 xl:grid-cols-2 2xl:grid-cols-3"
    >
      {ui.visibleTheses.map((thesis, idx) => (
        <motion.div
          key={thesis.id}
          variants={KANON_FADE_UP_ITEM}
          className={cn(
            "row-span-4 mb-5 grid grid-rows-subgrid rounded-card transition-shadow duration-150 ease-[var(--ease-kanon)]",
            idx === ui.selectedIndex &&
              "ring-[1.5px] ring-accent-coral/75 ring-offset-2 ring-offset-canvas",
          )}
        >
          <ThesisBentoCard
            thesis={thesis}
            liveQuote={market.quotes[thesis.ticker]}
            onQuickInspect={ui.setPreviewThesis}
          />
        </motion.div>
      ))}
    </motion.section>
  );
}

function renderCollectionBody({ ui, ext, market, analytics }: CockpitStageProps) {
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
  return <ThesisCardsGrid ui={ui} market={market} />;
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
