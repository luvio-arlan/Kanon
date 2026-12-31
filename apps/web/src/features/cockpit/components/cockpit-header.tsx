"use client";

import type { PortfolioAnalytics, ThesisDetail } from "@kanon/core";
import { ActionMenu, Button, KANON_TITLE_SWAP, SearchField } from "@kanon/ui";
import { IconChevronDown, IconInbox, IconPlus } from "@tabler/icons-react";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import type { RefObject } from "react";
import { useHasOpened } from "@/shared/hooks/use-has-opened";
import { useInboxUnread } from "../lib/use-inbox-unread";
import { PortfolioSignals, type QuoteFreshness, QuoteStamp } from "./cockpit-header-telemetry";

const CockpitWorkflowSheets = dynamic(
  () => import("./overlays/inbox-and-ledger-sheets").then((m) => m.CockpitWorkflowSheets),
  { ssr: false },
);

export type CockpitFilter = "all" | "hurdle" | "attractive" | "attention" | "archived";
export type CockpitViewMode = "score" | "table" | "catalysts" | "comps";
export type CockpitSortBy = "index" | "odds" | "cagr" | "margin";

export type CockpitFilterCounts = Record<CockpitFilter, number>;

export interface CockpitHeaderProps {
  analytics: PortfolioAnalytics;
  reviewCount: number;
  quotes: QuoteFreshness;
  theses: readonly ThesisDetail[];
  filter: CockpitFilter;
  viewMode: CockpitViewMode;
  sortBy: CockpitSortBy;
  query: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  inboxOpen: boolean;
  onOpenInbox: () => void;
  onCloseInbox: () => void;
  ledgerOpen: boolean;
  onCloseLedger: () => void;
  initialUnreadInboxCount?: number;
  onSortChange: (next: CockpitSortBy) => void;
  onQueryChange: (next: string) => void;
  onNewThesis: () => void;
  onFocusBuyZone: () => void;
  onFocusWarnings: () => void;
  onFocusReview: () => void;
  onOpenStressTest: () => void;
}

const SORT_OPTIONS: ReadonlyArray<{ id: CockpitSortBy; label: string }> = [
  { id: "index", label: "默认" },
  { id: "odds", label: "赔率 ↓" },
  { id: "cagr", label: "年化 ↓" },
  { id: "margin", label: "安全边际 ↓" },
];

const VIEW_TITLES: Record<string, string> = {
  matrix: "横向赔率矩阵",
  catalysts: "催化剂日程",
  comps: "同业预期横评",
  all: "研究总览",
  hurdle: "买点内 · 15% 年化门槛",
  attractive: "高赔率机会",
  attention: "假设预警",
  archived: "已归档观察",
};

function SortCompactDropdown(p: {
  sortBy: CockpitSortBy;
  onSortChange: (next: CockpitSortBy) => void;
}) {
  const activeLabel = SORT_OPTIONS.find((opt) => opt.id === p.sortBy)?.label ?? "默认";
  const items = SORT_OPTIONS.map((opt) => ({
    id: opt.id,
    label: opt.label,
    selected: p.sortBy === opt.id,
    onSelect: () => p.onSortChange(opt.id),
  }));
  return (
    <ActionMenu
      ariaLabel="标的排序方式"
      items={items}
      triggerClassName="h-10 rounded-l-none border-l-0 px-2.5 text-xs text-ink-secondary"
      trigger={
        <>
          <span>{activeLabel}</span>
          <IconChevronDown
            size={13}
            stroke={1.5}
            className="kanon-chevron text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
          />
        </>
      }
    />
  );
}

function MastheadActions(
  props: CockpitHeaderProps & { unreadCount: number; onOpenInbox: () => void },
) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center xl:flex-none">
        <SearchField
          value={props.query}
          onChange={props.onQueryChange}
          inputRef={props.searchInputRef}
          placeholder="筛选代码或公司"
          ariaLabel="筛选标的"
          className={`min-w-0 flex-1 xl:flex-none ${props.viewMode === "score" ? "xl:w-48" : "xl:w-52"}`}
          inputClassName={props.viewMode === "score" ? "rounded-r-none" : undefined}
        />
        {props.viewMode === "score" ? (
          <SortCompactDropdown sortBy={props.sortBy} onSortChange={props.onSortChange} />
        ) : null}
      </div>
      <Button
        variant="outline"
        size="md"
        aria-label={
          props.unreadCount > 0 ? `研究收件箱（${props.unreadCount} 条未读）` : "研究收件箱"
        }
        onClick={props.onOpenInbox}
        className="relative px-2.5"
      >
        <IconInbox size={16} stroke={1.5} />
        {props.unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-pill bg-accent-coral"
          />
        ) : null}
      </Button>
      <Button
        variant="primary"
        size="md"
        onClick={props.onNewThesis}
        className="hidden lg:inline-flex"
      >
        <IconPlus size={16} stroke={1.5} />
        <span>新建标的</span>
      </Button>
    </div>
  );
}

function resolveHeaderTitleKey(viewMode: CockpitViewMode, filter: CockpitFilter): string {
  if (viewMode === "table") return "matrix";
  if (viewMode === "catalysts" || viewMode === "comps") return viewMode;
  return filter;
}

export function CockpitHeader(props: CockpitHeaderProps) {
  const { unreadCount, refreshUnread } = useInboxUnread(props.initialUnreadInboxCount);
  const sheetsMounted = useHasOpened(props.inboxOpen || props.ledgerOpen);

  const titleKey = resolveHeaderTitleKey(props.viewMode, props.filter);
  const title = VIEW_TITLES[titleKey] ?? "研究总览";
  return (
    <section>
      <header className="flex flex-col justify-between gap-4 pb-2 xl:flex-row xl:items-end">
        <div className="space-y-1.5">
          <motion.h1
            key={titleKey}
            variants={KANON_TITLE_SWAP}
            initial="hidden"
            animate="visible"
            className="text-step-title font-semibold leading-tight tracking-[-0.025em] text-ink-primary sm:text-display-sm"
          >
            {title}
          </motion.h1>
          <QuoteStamp quotes={props.quotes} />
        </div>
        <MastheadActions {...props} unreadCount={unreadCount} onOpenInbox={props.onOpenInbox} />
      </header>
      {props.viewMode === "score" ? (
        <PortfolioSignals
          analytics={props.analytics}
          onFocusBuyZone={props.onFocusBuyZone}
          onFocusWarnings={props.onFocusWarnings}
          reviewCount={props.reviewCount}
          onFocusReview={props.onFocusReview}
          onOpenStressTest={props.onOpenStressTest}
        />
      ) : null}
      {sheetsMounted ? (
        <CockpitWorkflowSheets
          inboxOpen={props.inboxOpen}
          ledgerOpen={props.ledgerOpen}
          theses={props.theses}
          onCloseInbox={() => {
            props.onCloseInbox();
            refreshUnread();
          }}
          onCloseLedger={props.onCloseLedger}
        />
      ) : null}
    </section>
  );
}
