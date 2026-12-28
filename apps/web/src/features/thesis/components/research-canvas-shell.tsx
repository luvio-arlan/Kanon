"use client";

import { WorkbenchShell } from "@kanon/ui";
import { DraftOwner } from "@/shared/hooks/use-thesis-step-draft";
import { renderAgentDock } from "./agent/agent-surface-bridge";
import { buildAgentPanel } from "./agent/build-agent-panel";
import { CanvasOverlaysBridge } from "./agent/canvas-overlays-bridge";
import { type ResearchCanvasShellProps, useCanvasBindings } from "./canvas/canvas-bindings";
import { CanvasStageSection, StageTopBanner } from "./canvas/canvas-stage";
import { buildMobileChrome, ResearchSidebar } from "./canvas-chrome";
import { countFindingsByStep } from "./diagnosis/use-thesis-diagnosis";

export type { ResearchCanvasShellProps } from "./canvas/canvas-bindings";

export function ResearchCanvasShell(props: ResearchCanvasShellProps) {
  const b = useCanvasBindings(props);
  const { ui, ctrl, agent, actions } = b;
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
            livePrice={b.live.quote?.effectivePrice}
            collapsed={ctx.collapsed}
            isMobile={ctx.isMobile}
            onToggleCollapse={ctx.onToggleCollapse}
            onCloseMobile={ctx.closeMobile}
            onBeforeSwitch={ui.flushPending}
            onSelectStep={ui.jumpToStep}
            openFindings={countFindingsByStep(b.diagnosis)}
            onOpenCommand={() => ui.setModal("cmd", true)}
            onOpenSettings={() => ui.setModal("ai", true)}
            onToggleFocus={ui.toggleFocus}
          />
        )}
      >
        <DraftOwner key={props.currentUser.id} value={ctrl.canWrite ? props.currentUser.id : null}>
          <StageTopBanner b={b} />
          <CanvasStageSection props={props} b={b} />
        </DraftOwner>
      </WorkbenchShell>
      <CanvasOverlaysBridge
        {...{ ctrl, ui, actions, agent, panel }}
        surface={b.surface}
        currentUser={props.currentUser}
      />
    </>
  );
}
