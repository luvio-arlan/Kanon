import { resolveThesisCurrency } from "@kanon/core";
import { buildReferenceOptions } from "../../lib/composer-options";
import type { CanvasBindings } from "../canvas/canvas-bindings";
import type { AgentPanelProps } from "./dock/agent-panel-props";

export function buildAgentPanel(b: CanvasBindings): AgentPanelProps {
  const { agent, ctrl, live, ui } = b;
  return {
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
    ask: agent.ask,
    running: agent.running,
    runError: agent.runError,
    activeRunId: agent.runId,
    runsHistory: agent.runsHistory,
    traces: agent.traces,
    partial: agent.partial,
    briefing: agent.briefing,
    appliedIds: agent.appliedIds,
    onRun: agent.runAgent,
    onStop: agent.stopAgent,
    onSelectRun: agent.selectRun,
    onDeleteRun: agent.deleteRun,
    onSelectStep: ui.jumpToStep,
    onApplyProposals: (proposalIds) =>
      agent.applyProposals({
        proposalIds,
        ctrl,
        onBeforeApply: ui.flushPending,
        onPromoteExitRule: b.promoteRule,
      }),
  };
}
