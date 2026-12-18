"use client";

import { type PublicUser, resolveThesisCurrency } from "@kanon/core";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useHasOpened } from "@/shared/hooks/use-has-opened";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import type { useCanvasChromeState } from "../../hooks/use-canvas-chrome";
import type { useResearchAgent } from "../../hooks/use-research-agent";
import type { useResearchCanvas } from "../../hooks/use-research-canvas";
import { quoteQuestion } from "../../hooks/use-selection-ask";
import { CanvasOverlays, type useCanvasShellActions } from "../canvas-footer-controls";
import { SelectionAskChip } from "./selection-ask-chip";

const AgentResearchSheet = dynamic(
  () => import("../agent-research-sheet").then((m) => m.AgentResearchSheet),
  { ssr: false, loading: () => <AgentSheetPlaceholder /> },
);

function AgentSheetPlaceholder() {
  return (
    <div
      role="status"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col gap-4 border-l border-strong bg-surface-elevated p-6 shadow-overlay"
    >
      <span className="text-sm text-ink-muted">正在打开 IC Agent…</span>
      <div aria-hidden="true" className="kanon-shimmer h-24 rounded-panel" />
      <div aria-hidden="true" className="kanon-shimmer h-48 rounded-panel" />
    </div>
  );
}

interface AgentSheetBridgeProps {
  open: boolean;
  ticker: string;
  companyName: string;
  currency: string;
  canWrite: boolean;
  agent: ReturnType<typeof useResearchAgent>;
  livePrice?: number;
  onOpenChange: (o: boolean) => void;
  onApplyProposals: (proposalIds: readonly string[]) => Promise<void>;
}

function AgentSheetBridge(p: AgentSheetBridgeProps) {
  const { open, agent } = p;
  const mounted = useHasOpened(open);
  useEffect(() => {
    if (open) void agent.loadHistory();
  }, [agent.loadHistory, open]);
  if (!mounted) return null;
  return (
    <AgentResearchSheet
      {...{
        open,
        ticker: p.ticker,
        companyName: p.companyName,
        currency: p.currency,
        canWrite: p.canWrite,
        livePrice: p.livePrice,
        onOpenChange: p.onOpenChange,
        onApplyProposals: p.onApplyProposals,
      }}
      running={agent.running}
      runError={agent.runError}
      ask={agent.ask}
      activeRunId={agent.runId}
      runsHistory={agent.runsHistory}
      traces={agent.traces}
      partial={agent.partial}
      briefing={agent.briefing}
      appliedIds={agent.appliedIds}
      onRun={agent.runAgent}
      onStop={agent.stopAgent}
      onSelectRun={agent.selectRun}
      onDeleteRun={agent.deleteRun}
    />
  );
}

interface CanvasOverlaysBridgeProps {
  ctrl: ReturnType<typeof useResearchCanvas>;
  ui: ReturnType<typeof useCanvasChromeState>;
  actions: ReturnType<typeof useCanvasShellActions>;
  agent: ReturnType<typeof useResearchAgent>;
  currentUser?: PublicUser;
  livePrice?: number;
  liveQuoteCurrency?: string | null;
  onApplyProposals: (proposalIds: readonly string[]) => Promise<void>;
}

export function CanvasOverlaysBridge(p: CanvasOverlaysBridgeProps) {
  const { ctrl, ui, actions, agent } = p;
  const currency = resolveThesisCurrency({
    ticker: ctrl.thesis.ticker,
    liveQuoteCurrency: p.liveQuoteCurrency,
    secReportingCurrency: ctrl.secSnapshot?.reportingCurrency,
  });
  return (
    <>
      <CanvasOverlays
        thesis={ctrl.thesis}
        currentUser={p.currentUser}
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
      <AgentSheetBridge
        open={ui.modals.agent}
        ticker={ctrl.thesis.ticker}
        companyName={ctrl.thesis.companyName}
        currency={currency}
        canWrite={ctrl.canWrite}
        agent={agent}
        livePrice={p.livePrice}
        onOpenChange={(o) => ui.setModal("agent", o)}
        onApplyProposals={p.onApplyProposals}
      />
      <SelectionAskChip
        enabled={!ui.modals.agent}
        onAsk={(text) => {
          agent.ask.onPrefill(quoteQuestion(text));
          ui.setModal("agent", true);
        }}
      />
    </>
  );
}
