"use client";

import type { MarketQuoteSnapshot, PublicUser, ThesisDetail, ThesisSummary } from "@kanon/core";
import { AgentStaves, Button, SidebarSearchTrigger, SidebarTopRow } from "@kanon/ui";
import { SidebarAccountBar } from "@/features/auth/public-account-menu";
import { BackToCockpit } from "@/shared/components/back-to-cockpit";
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
        <AgentStaves size={17} tone="inverse" />
        <span>Agent</span>
      </Button>
    ),
  };
}

export interface ResearchSidebarProps {
  currentUser: PublicUser;
  thesis: ThesisDetail;
  quote?: MarketQuoteSnapshot | null;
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
  onOpenSettings: (tab: "general" | "account") => void;
}

export function ResearchSidebar(props: ResearchSidebarProps) {
  return (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <div className="kanon-scroll-quiet flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-3">
        <SidebarTopRow collapsed={props.collapsed} onToggleCollapse={props.onToggleCollapse}>
          <BackToCockpit collapsed={props.collapsed} onBeforeLeave={props.onBeforeSwitch} />
        </SidebarTopRow>
        <div className={props.collapsed ? "px-2" : "px-3"}>
          <SidebarSearchTrigger
            collapsed={props.collapsed}
            onClick={() => {
              props.onCloseMobile();
              props.onOpenCommand();
            }}
          />
        </div>
        <CompanySwitcherTile
          thesis={props.thesis}
          allTheses={props.allTheses}
          collapsed={props.collapsed}
          onBeforeSwitch={props.onBeforeSwitch}
        />
        <div className={props.collapsed ? "px-2" : "px-3"}>
          <StepRail
            activeStep={props.activeStep}
            thesis={props.thesis}
            quote={props.quote}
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
      <SidebarAccountBar
        currentUser={props.currentUser}
        collapsed={props.collapsed}
        settingsLabel="工作台设置与归档"
        onOpenSettings={(tab) => {
          props.onCloseMobile();
          props.onOpenSettings(tab);
        }}
      />
    </div>
  );
}
