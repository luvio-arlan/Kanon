"use client";

import type { PublicUser } from "@kanon/core";
import type { SettingsTabId } from "@/features/ai-settings";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import type { useAgentSurface } from "../../hooks/use-agent-surface";
import type { useCanvasChromeState } from "../../hooks/use-canvas-chrome";
import type { useResearchAgent } from "../../hooks/use-research-agent";
import type { useResearchCanvas } from "../../hooks/use-research-canvas";
import { quoteQuestion } from "../../hooks/use-selection-ask";
import { CanvasOverlays, type useCanvasShellActions } from "../canvas-footer-controls";
import { AgentSheetHost } from "./agent-surface-bridge";
import type { AgentPanelProps } from "./dock/agent-panel-props";
import { SelectionAskChip } from "./selection-ask-chip";

interface CanvasOverlaysBridgeProps {
  ctrl: ReturnType<typeof useResearchCanvas>;
  ui: ReturnType<typeof useCanvasChromeState>;
  actions: ReturnType<typeof useCanvasShellActions>;
  agent: ReturnType<typeof useResearchAgent>;
  surface: ReturnType<typeof useAgentSurface>;
  panel: AgentPanelProps;
  currentUser?: PublicUser;
  settingsTab: SettingsTabId;
}

export function CanvasOverlaysBridge(p: CanvasOverlaysBridgeProps) {
  const { ctrl, ui, actions, agent } = p;
  return (
    <>
      <CanvasOverlays
        thesis={ctrl.thesis}
        currentUser={p.currentUser}
        settingsTab={p.settingsTab}
        deleting={ctrl.deleting}
        commandOpen={ui.modals.cmd}
        aiModalOpen={ui.modals.ai}
        deleteOpen={ui.modals.del}
        commandGroups={actions.commandGroups}
        onCommandOpen={(o) => ui.setModal("cmd", o)}
        onAiModalOpen={(o) => ui.setModal("ai", o)}
        onDeleteOpen={(o) => ui.setModal("del", o)}
        onByokChanged={() => ui.setHasByok(Boolean(readByokConfig()))}
        onConfirmDelete={actions.handleConfirmDelete}
      />
      <AgentSheetHost
        surface={p.surface}
        panel={p.panel}
        open={ui.modals.agent}
        onOpened={agent.loadHistory}
      />
      <SelectionAskChip
        enabled={!p.surface.sheetOpen}
        onAsk={(text) => {
          agent.ask.onStage(quoteQuestion(text));
          ui.setModal("agent", true);
        }}
      />
    </>
  );
}
