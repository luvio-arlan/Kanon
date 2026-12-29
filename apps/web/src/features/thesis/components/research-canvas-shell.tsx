"use client";

import { WorkbenchShell } from "@kanon/ui";
import { useState } from "react";
import type { SettingsTabId } from "@/features/ai-settings";
import { DraftOwner } from "@/shared/hooks/use-thesis-step-draft";
import { useWarmChunks } from "@/shared/hooks/use-warm-chunks";
import { useRememberCompanies } from "@/shared/lib/company/known-companies";
import { renderAgentDock, warmAgentDock } from "./agent/agent-surface-bridge";
import { buildAgentPanel } from "./agent/build-agent-panel";
import { CanvasOverlaysBridge } from "./agent/canvas-overlays-bridge";
import { type ResearchCanvasShellProps, useCanvasBindings } from "./canvas/canvas-bindings";
import { CanvasStageSection, StageTopBanner } from "./canvas/canvas-stage";
import { buildMobileChrome, ResearchSidebar } from "./canvas-chrome";
import { CANVAS_STEP_LOADERS } from "./canvas-step-renderer";
import { countFindingsByStep } from "./diagnosis/use-thesis-diagnosis";

export type { ResearchCanvasShellProps } from "./canvas/canvas-bindings";

const CANVAS_CHUNKS = [
  ...CANVAS_STEP_LOADERS,
  warmAgentDock,
  () => import("@kanon/ui/command-menu"),
];

export function ResearchCanvasShell(props: ResearchCanvasShellProps) {
  const b = useCanvasBindings(props);
  useWarmChunks(CANVAS_CHUNKS);
  useRememberCompanies(props.allTheses);
  const { ui, ctrl } = b;
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>("general");
  const openAgent = () => ui.setModal("agent", true);
  const mobile = buildMobileChrome(ctrl.thesis, openAgent);
  const panel = buildAgentPanel(b);
  return (
    <>
      <WorkbenchShell
        voice={ui.nav.step}
        hideSidebar={ui.focusMode}
        mobileTitle={mobile.title}
        mobileActions={mobile.actions}
        aside={renderAgentDock(b.surface, panel)}
        sidebar={(ctx) => (
          <ResearchSidebar
            {...{ thesis: ctrl.thesis, allTheses: props.allTheses, activeStep: ui.nav.step }}
            currentUser={props.currentUser}
            livePrice={b.live.quote?.effectivePrice}
            collapsed={ctx.collapsed}
            isMobile={ctx.isMobile}
            onToggleCollapse={ctx.onToggleCollapse}
            onCloseMobile={ctx.closeMobile}
            onBeforeSwitch={ui.flushPending}
            onSelectStep={ui.jumpToStep}
            openFindings={countFindingsByStep(b.diagnosis)}
            onOpenCommand={() => ui.setModal("cmd", true)}
            onOpenSettings={(tab) => {
              setSettingsTab(tab);
              ui.setModal("ai", true);
            }}
          />
        )}
      >
        <DraftOwner key={props.currentUser.id} value={ctrl.canWrite ? props.currentUser.id : null}>
          <StageTopBanner b={b} />
          <CanvasStageSection props={props} b={b} />
        </DraftOwner>
      </WorkbenchShell>
      <CanvasOverlaysBridge
        {...{ ctrl, ui, actions: b.actions, agent: b.agent, surface: b.surface, panel }}
        settingsTab={settingsTab}
        currentUser={props.currentUser}
      />
    </>
  );
}
