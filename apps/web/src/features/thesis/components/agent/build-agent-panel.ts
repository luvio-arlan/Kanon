import { resolveThesisCurrency } from "@kanon/core";
import { toast } from "sonner";
import { buildReferenceOptions } from "../../lib/composer-options";
import type { CanvasBindings } from "../canvas/canvas-bindings";
import type { AgentPanelProps } from "./dock/agent-panel-props";

function prepareDraft(ui: CanvasBindings["ui"]) {
  return async () => {
    await ui.flushPending();
    if (!ui.hasPendingDraft()) return true;
    toast.error("档案仍有未保存的修改，请先处理保存问题。");
    return false;
  };
}

export function buildAgentPanel(b: CanvasBindings): AgentPanelProps {
  const { agent, ctrl, live, ui } = b;
  const saveDraft = prepareDraft(ui);
  return {
    businessFilter: ctrl.thesis.businessFilter,
    ticker: ctrl.thesis.ticker,
    companyName: ctrl.thesis.companyName,
    currency: resolveThesisCurrency({
      ticker: ctrl.thesis.ticker,
      liveQuoteCurrency: live.quote?.currency,
      secReportingCurrency: ctrl.secSnapshot?.reportingCurrency,
    }),
    canWrite: ctrl.canWrite,
    livePrice: live.quote?.effectivePrice,
    diagnosis: b.diagnosis,
    references: buildReferenceOptions(ctrl.thesis, ctrl.researchNotes),
    ask: {
      ...agent.ask,
      onAsk: async (question) => {
        if (await saveDraft()) await agent.ask.onAsk(question);
      },
    },
    running: agent.running,
    runError: agent.runError,
    activeRunId: agent.runId,
    runsHistory: agent.runsHistory,
    traces: agent.traces,
    partial: agent.partial,
    briefing: agent.briefing,
    appliedIds: agent.appliedIds,
    onRun: async () => {
      if (await saveDraft()) await agent.runAgent();
    },
    onStop: agent.stopAgent,
    onSelectRun: agent.selectRun,
    onDeleteRun: agent.deleteRun,
    onSelectStep: ui.jumpToStep,
    onApplyProposals: (proposalIds) =>
      agent.applyProposals({
        proposalIds,
        ctrl,
        onBeforeApply: saveDraft,
        onPromoteExitRule: b.promoteRule,
      }),
  };
}
