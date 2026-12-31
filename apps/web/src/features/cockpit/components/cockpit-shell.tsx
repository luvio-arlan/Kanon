"use client";

import {
  calculatePortfolioAnalytics,
  diagnosePortfolio,
  type GlossaryTerm,
  type PublicUser,
  type ThesisDetail,
  todayIsoUtc,
} from "@kanon/core";
import { Button, WorkbenchShell } from "@kanon/ui";
import { IconPlus } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import type { SettingsTabId } from "@/features/ai-settings";
import { useWarmChunks } from "@/shared/hooks/use-warm-chunks";
import { useRememberCompanies } from "@/shared/lib/company/known-companies";
import { useCockpitState } from "../lib/cockpit-state";
import type { CockpitViewState } from "../lib/cockpit-view-params";
import { usePortfolioOverlayState } from "../lib/use-portfolio-overlays";
import { CockpitHeader } from "./cockpit-header";
import { headerQuotes } from "./cockpit-header-telemetry";
import { CockpitSidebar } from "./cockpit-sidebar";
import { CockpitOverlays } from "./overlays/cockpit-overlays";
import { REVIEW_QUEUE_ID } from "./score/review-queue";
import { type CockpitStageProps, ThesisCollectionView } from "./views/cockpit-collection-view";

export interface CockpitShellProps {
  initialTheses: ThesisDetail[];
  glossary: readonly GlossaryTerm[];
  currentUser: PublicUser;
  initialView?: CockpitViewState;
  initialUnreadInboxCount?: number;
}

const COCKPIT_CHUNKS = [
  () => import("./thesis-preview-sheet"),
  () => import("./new-thesis/new-thesis-modal"),
  () => import("./portfolio-comparison-table"),
  () => import("./overlays/inbox-and-ledger-sheets"),
  () => import("@/features/portfolio/public-sheets"),
  () => import("@kanon/ui/command-menu"),
];
const QUEUE_WAIT_FRAMES = 60;

function scrollToReviewQueue(framesLeft = QUEUE_WAIT_FRAMES) {
  const queue = document.getElementById(REVIEW_QUEUE_ID);
  if (queue)
    queue.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  else if (framesLeft > 0) requestAnimationFrame(() => scrollToReviewQueue(framesLeft - 1));
}

function buildHeaderProps(
  { ui, ext, analytics, market, diagnosis }: CockpitStageProps,
  sheets: {
    inboxOpen: boolean;
    onOpenInbox: () => void;
    onCloseInbox: () => void;
    ledgerOpen: boolean;
    onCloseLedger: () => void;
    initialUnreadInboxCount?: number;
  },
) {
  return {
    analytics,
    reviewCount: diagnosis.queue.length,
    quotes: headerQuotes(market, ui.theses),
    theses: ui.theses,
    filter: ui.filter,
    viewMode: ui.viewMode,
    sortBy: ui.sortBy,
    query: ui.query,
    searchInputRef: ui.searchInputRef,
    ...sheets,
    onSortChange: ui.setSortBy,
    onQueryChange: ui.setQuery,
    onNewThesis: () => ui.setModal("create", true),
    onFocusBuyZone: () => {
      ui.setViewMode("score");
      ui.setQuery("");
      ui.setFilter("hurdle");
      ui.setSortBy("margin");
    },
    onFocusReview: () => {
      ui.setViewMode("score");
      ui.resetFilters();
      requestAnimationFrame(() => scrollToReviewQueue());
    },
    onFocusWarnings: () => {
      ui.setViewMode("score");
      ui.setQuery("");
      ui.setFilter("attention");
    },
    onOpenStressTest: () => ext.setStressOpen(true),
  };
}

function useCockpitRuntime(
  initialTheses: ThesisDetail[],
  glossary: readonly GlossaryTerm[],
  initialView?: CockpitViewState,
) {
  const ui = useCockpitState(initialTheses, glossary, initialView);
  useWarmChunks(COCKPIT_CHUNKS);
  useRememberCompanies(initialTheses);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>("general");
  const [inboxOpen, setInboxOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const openSettings = (tab: SettingsTabId = "general") => {
    setSettingsTab(tab);
    ui.setModal("ai", true);
  };
  const market = ui.market;
  const ext = usePortfolioOverlayState(ui, market.mergeQuotes);
  ui.externalOverlayOpenRef.current =
    ext.compareOpen ||
    ext.importOpen ||
    ext.stressOpen ||
    ext.calibrationOpen ||
    ledgerOpen ||
    inboxOpen;
  const analytics = useMemo(() => calculatePortfolioAnalytics(ui.theses), [ui.theses]);
  const diagnosis = useMemo(() => diagnosePortfolio(ui.theses, todayIsoUtc()), [ui.theses]);
  return {
    ui,
    settingsTab,
    inboxOpen,
    setInboxOpen,
    ledgerOpen,
    setLedgerOpen,
    openSettings,
    market,
    ext,
    analytics,
    diagnosis,
  };
}

function buildSidebarProps(
  currentUser: PublicUser,
  r: ReturnType<typeof useCockpitRuntime>,
  s: {
    collapsed: boolean;
    isMobile: boolean;
    onToggleCollapse: () => void;
    closeMobile: () => void;
  },
) {
  return {
    currentUser,
    theses: r.ui.theses,
    filter: r.ui.filter,
    filterCounts: r.ui.filterCounts,
    viewMode: r.ui.viewMode,
    refreshingPrices: r.ext.refreshingPrices,
    collapsed: s.collapsed,
    isMobile: s.isMobile,
    onToggleCollapse: s.onToggleCollapse,
    onCloseMobile: s.closeMobile,
    onSelectFilter: r.ui.setFilter,
    onSelectViewMode: r.ui.setViewMode,
    onOpenCommand: () => r.ui.setModal("cmd", true),
    onRefreshPrices: () => r.ext.setPriceOpen(true),
    onOpenStressTest: () => r.ext.setStressOpen(true),
    onOpenCalibration: () => r.ext.setCalibrationOpen(true),
    onOpenLedger: () => r.setLedgerOpen(true),
    onOpenSettings: () => r.openSettings("general"),
    onOpenAccountSettings: () => r.openSettings("account"),
  };
}

function MobileCreateButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="primary" size="sm" onClick={onClick}>
      <IconPlus size={15} stroke={1.5} />
      <span>新建</span>
    </Button>
  );
}

function buildSheetProps(
  r: ReturnType<typeof useCockpitRuntime>,
  initialUnreadInboxCount?: number,
) {
  return {
    inboxOpen: r.inboxOpen,
    onOpenInbox: () => r.setInboxOpen(true),
    onCloseInbox: () => r.setInboxOpen(false),
    ledgerOpen: r.ledgerOpen,
    onCloseLedger: () => r.setLedgerOpen(false),
    initialUnreadInboxCount,
  };
}

export function CockpitShell({
  initialTheses,
  glossary,
  currentUser,
  initialView,
  initialUnreadInboxCount,
}: CockpitShellProps) {
  const r = useCockpitRuntime(initialTheses, glossary, initialView);
  const openMarketSettings = () => r.openSettings("market");
  const quotesPending = r.market.settled ? undefined : "";
  const mobileBtn = <MobileCreateButton onClick={() => r.ui.setModal("create", true)} />;
  return (
    <>
      <WorkbenchShell
        mobileActions={mobileBtn}
        sidebar={(s) => (
          <div className="contents" data-quotes-pending={quotesPending}>
            <CockpitSidebar {...buildSidebarProps(currentUser, r, s)} />
          </div>
        )}
      >
        <div
          className="mx-auto w-full max-w-[1480px] space-y-5 px-5 pb-16 pt-6 sm:px-8 lg:px-12 lg:pt-9"
          data-quotes-pending={quotesPending}
          aria-busy={quotesPending !== undefined}
        >
          <CockpitHeader
            {...buildHeaderProps(
              { ...r, onOpenMarketSettings: openMarketSettings },
              buildSheetProps(r, initialUnreadInboxCount),
            )}
          />
          <ThesisCollectionView {...r} onOpenMarketSettings={openMarketSettings} />
        </div>
      </WorkbenchShell>
      <CockpitOverlays
        ui={r.ui}
        ext={r.ext}
        market={r.market}
        currentUser={currentUser}
        settingsTab={r.settingsTab}
      />
    </>
  );
}
