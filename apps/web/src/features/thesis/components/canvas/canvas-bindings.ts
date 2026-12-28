"use client";

import type {
  GlossaryTerm,
  InboundCrossCheck,
  PublicUser,
  QuarterlyReview,
  ResearchNote,
  SavedAgentRun,
  SecSnapshot,
  ThesisDetail,
  ThesisRevision,
  ThesisSummary,
} from "@kanon/core";
import { useCallback, useState } from "react";
import { useAgentSurface } from "../../hooks/use-agent-surface";
import { useCanvasChromeState } from "../../hooks/use-canvas-chrome";
import { useResearchAgent } from "../../hooks/use-research-agent";
import { type InitialCopilotState, useResearchCanvas } from "../../hooks/use-research-canvas";
import { useThesisLiveQuote } from "../../hooks/use-thesis-live-quote";
import type { StepId } from "../canvas-chrome";
import { useCanvasShellActions } from "../canvas-footer-controls";
import { useThesisDiagnosis } from "../diagnosis/use-thesis-diagnosis";

export interface ResearchCanvasAccess {
  canWrite: boolean;
  canDelete: boolean;
  canDecide: boolean;
  canComment: boolean;
}

export interface ResearchCanvasShellProps {
  currentUser: PublicUser;
  initialThesis: ThesisDetail;
  access?: ResearchCanvasAccess;
  initialStep?: StepId;
  allTheses: readonly ThesisSummary[];
  glossary: readonly GlossaryTerm[];
  initialSecSnapshot: SecSnapshot | null;
  initialRestatements?: ReadonlyArray<{
    concept: string;
    periodEnd: string;
    originalValue: number;
    restatedValue: number;
    restatedAccession: string;
  }>;
  initialCopilot: InitialCopilotState;
  initialRevisions: readonly ThesisRevision[];
  initialReviews: readonly QuarterlyReview[];
  initialAgentRun: SavedAgentRun | null;
  inboundCrossChecks: readonly InboundCrossCheck[];
  initialResearchNotes?: readonly ResearchNote[];
}

function useCanvasController(props: ResearchCanvasShellProps, hasPendingDraft: () => boolean) {
  return useResearchCanvas(
    props.initialThesis,
    props.initialSecSnapshot,
    props.initialCopilot,
    props.initialRevisions,
    props.initialReviews,
    props.initialResearchNotes ?? [],
    {
      canWrite: props.access?.canWrite ?? true,
      initialRestatements: props.initialRestatements,
      hasPendingDraft,
    },
  );
}

export function useCanvasBindings(props: ResearchCanvasShellProps) {
  const [promotedRule, setPromotedRule] = useState<string | null>(null);
  const ui = useCanvasChromeState(props.initialThesis.id, props.allTheses, props.initialStep ?? 1);
  const ctrl = useCanvasController(props, ui.hasPendingDraft);
  const agent = useResearchAgent(ctrl.thesis.id, props.initialAgentRun);
  const live = useThesisLiveQuote(ctrl.thesis.ticker);
  const closeAgent = useCallback(() => ui.setModal("agent", false), [ui.setModal]);
  const surface = useAgentSurface(ui.modals.agent, closeAgent);
  const diagnosis = useThesisDiagnosis(ctrl.thesis, ctrl.secSnapshot, live.quote);
  const actions = useCanvasShellActions({
    ctrl,
    allTheses: props.allTheses,
    glossary: props.glossary,
    onSelectStep: ui.jumpToStep,
    onFlushPending: ui.flushPending,
    onToggleFocus: ui.toggleFocus,
    onOpenAgent: () => ui.setModal("agent", true),
    onOpenAi: () => ui.setModal("ai", true),
    onCloseDelete: () => ui.setModal("del", false),
  });
  const promoteRule = (rule: string) => {
    setPromotedRule(rule);
    if (!surface.docked) closeAgent();
    ui.jumpToStep(5);
  };
  const askAgent = (question: string) => {
    agent.ask.onStage(question);
    ui.setModal("agent", true);
  };
  return {
    promotedRule,
    setPromotedRule,
    ui,
    ctrl,
    agent,
    live,
    surface,
    diagnosis,
    actions,
    promoteRule,
    askAgent,
  };
}

export type CanvasBindings = ReturnType<typeof useCanvasBindings>;
