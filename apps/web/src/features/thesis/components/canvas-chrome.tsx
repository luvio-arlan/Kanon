"use client";

import type { ThesisDetail, ThesisSummary } from "@kanon/core";
import { Button, cn, KanonMark, SidebarIconButton, SidebarThemeSwitch, Tooltip } from "@kanon/ui";
import {
  IconArrowLeft,
  IconFocus2,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconSearch,
  IconSettings,
  IconSparkles,
} from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { resolveCockpitHref } from "@/shared/lib/cockpit-return";
import { CompanySwitcherTile } from "./research-sidebar-parts";
import { type StepId, StepRail } from "./step-rail";

export { type StepId, StepRail };

export function buildMobileChrome(thesis: ThesisDetail, onOpenAgent: () => void) {
  return {
    title: (
      <span className="inline-flex min-w-0 items-center gap-2">
        <span className="truncate text-base font-semibold text-ink-primary">
          {thesis.companyName}
        </span>
        <span className="font-mono text-xs text-ink-muted">{thesis.ticker}</span>
      </span>
    ),
    actions: (
      <Button variant="primary" size="sm" onClick={onOpenAgent}>
        <IconSparkles size={15} stroke={1.5} className="text-accent-coral" />
        <span>Agent</span>
      </Button>
    ),
  };
}

export interface ResearchSidebarProps {
  thesis: ThesisDetail;
  livePrice?: number;
  allTheses: readonly ThesisSummary[];
  activeStep: StepId;
  openFindings?: Partial<Record<StepId, number>>;
  collapsed: boolean;
  isMobile?: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onBeforeSwitch?: () => Promise<void>;
  onSelectStep: (step: StepId) => void;
  onOpenCommand: () => void;
  onOpenSettings: () => void;
  onToggleFocus: () => void;
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

function SidebarCollapseButton(p: { collapsed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={p.onToggle}
      aria-label={p.collapsed ? "展开侧栏" : "收起侧栏"}
      className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-muted hover:text-ink-primary lg:flex"
    >
      {p.collapsed ? (
        <IconLayoutSidebarLeftExpand size={17} stroke={1.5} />
      ) : (
        <IconLayoutSidebarLeftCollapse size={17} stroke={1.5} />
      )}
    </button>
  );
}

function SidebarTopHeader(p: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onBeforeLeave?: () => Promise<void>;
}) {
  const router = useRouter();
  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    const href = resolveCockpitHref();
    const leave = p.onBeforeLeave ? p.onBeforeLeave() : Promise.resolve();
    void leave.finally(() => router.push(href));
  };
  return (
    <div
      className={cn(
        "flex items-center px-3 pb-2 pt-3.5",
        p.collapsed ? "flex-col gap-2.5 px-2" : "justify-between",
      )}
    >
      <Tooltip content="返回研究工作台">
        <Link
          href="/"
          onClick={handleHomeClick}
          aria-label="返回研究工作台"
          className="kanon-hit-area group inline-flex items-center gap-2 text-sm font-medium text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          <IconArrowLeft
            size={16}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-x-0.5"
          />
          {!p.collapsed ? (
            <>
              <KanonMark size={16} accent />
              <span>工作台</span>
            </>
          ) : null}
        </Link>
      </Tooltip>
      <SidebarCollapseButton collapsed={p.collapsed} onToggle={p.onToggleCollapse} />
    </div>
  );
}

function SidebarBottomFooter(p: ResearchSidebarProps) {
  const closeThen = (run: () => void) => () => {
    p.onCloseMobile();
    run();
  };
  return (
    <div
      className={cn("flex shrink-0 items-center gap-1 px-3 py-3", p.collapsed && "flex-col px-2")}
    >
      <SidebarIconButton
        label="快捷检索 (⌘K)"
        icon={<IconSearch size={17} stroke={1.5} />}
        onClick={closeThen(p.onOpenCommand)}
      />
      <SidebarIconButton
        label="专注阅读 (F)"
        icon={<IconFocus2 size={17} stroke={1.5} />}
        onClick={closeThen(p.onToggleFocus)}
      />
      <SidebarThemeSwitch collapsed />
      <SidebarIconButton
        label="工作台设置与归档"
        icon={<IconSettings size={17} stroke={1.5} />}
        onClick={closeThen(p.onOpenSettings)}
      />
    </div>
  );
}

export function ResearchSidebar(props: ResearchSidebarProps) {
  return (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="kanon-scroll-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pb-2">
        <SidebarTopHeader
          collapsed={props.collapsed}
          onToggleCollapse={props.onToggleCollapse}
          onBeforeLeave={props.onBeforeSwitch}
        />
        <CompanySwitcherTile
          thesis={props.thesis}
          livePrice={props.livePrice}
          allTheses={props.allTheses}
          collapsed={props.collapsed}
          onBeforeSwitch={props.onBeforeSwitch}
        />
        <div className={props.collapsed ? "px-2" : "px-3"}>
          <StepRail
            activeStep={props.activeStep}
            thesis={props.thesis}
            livePrice={props.livePrice}
            collapsed={props.collapsed}
            openFindings={props.openFindings}
            layoutId={props.isMobile ? "research-step-tab-mobile" : "research-step-tab"}
            onSelect={(step) => {
              props.onSelectStep(step);
              props.onCloseMobile();
            }}
          />
        </div>
      </div>
      <SidebarBottomFooter {...props} />
    </div>
  );
}
