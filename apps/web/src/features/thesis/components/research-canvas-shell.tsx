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
import {
  Button,
  cn,
  KANON_STEP_VARIANTS,
  Kbd,
  useFirstPaintInitial,
  WorkbenchShell,
} from "@kanon/ui";
import { IconFocus2 } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { Suspense, useState } from "react";
import { DraftOwner } from "@/shared/hooks/use-thesis-step-draft";
import { useCanvasChromeState } from "../hooks/use-canvas-chrome";
import { useResearchAgent } from "../hooks/use-research-agent";
import { type InitialCopilotState, useResearchCanvas } from "../hooks/use-research-canvas";
import { useThesisLiveQuote } from "../hooks/use-thesis-live-quote";
import { CanvasOverlaysBridge } from "./agent/canvas-overlays-bridge";
import { buildMobileChrome, ResearchSidebar, type StepId } from "./canvas-chrome";
import { CanvasContextRibbon } from "./canvas-context-ribbon";
import { StepFooterNav, useCanvasShellActions } from "./canvas-footer-controls";
import { CanvasStepRenderer } from "./canvas-step-renderer";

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

function useCanvasBindings(props: ResearchCanvasShellProps) {
  const canWrite = props.access?.canWrite ?? true;
  const [promotedRule, setPromotedRule] = useState<string | null>(null);
  const ui = useCanvasChromeState(props.initialThesis.id, props.allTheses, props.initialStep ?? 1);
  const ctrl = useResearchCanvas(
    props.initialThesis,
    props.initialSecSnapshot,
    props.initialCopilot,
    props.initialRevisions,
    props.initialReviews,
    props.initialResearchNotes ?? [],
    {
      canWrite,
      initialRestatements: props.initialRestatements,
      hasPendingDraft: ui.hasPendingDraft,
    },
  );
  const agent = useResearchAgent(ctrl.thesis.id, props.initialAgentRun);
  const live = useThesisLiveQuote(ctrl.thesis.ticker);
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
    ui.setModal("agent", false);
    ui.jumpToStep(5);
  };
  return { promotedRule, setPromotedRule, ui, ctrl, agent, live, actions, promoteRule };
}

function StageTopBanner({ b }: { b: ReturnType<typeof useCanvasBindings> }) {
  const { ui, ctrl, live } = b;
  if (ui.focusMode) {
    return (
      <div className="no-print z-20 mb-6 flex justify-end lg:sticky lg:top-3">
        <Button
          variant="outline"
          size="sm"
          onClick={ui.toggleFocus}
          className="kanon-glass-ribbon rounded-pill border-hairline"
        >
          <IconFocus2 size={15} stroke={1.5} />
          <span>退出专注</span>
          <Kbd>F</Kbd>
        </Button>
      </div>
    );
  }
  return (
    <div className="contents" data-quotes-pending={live.settled ? undefined : ""}>
      <CanvasContextRibbon
        thesis={ctrl.thesis}
        liveQuote={live.quote}
        syncStatus={ctrl.canWrite ? ui.syncStatus : "idle"}
        syncFailure={ctrl.canWrite ? ui.syncFailure : null}
        readOnly={!ctrl.canWrite}
        onRetrySave={() => void ui.flushPending()}
        onOpenAgent={() => ui.setModal("agent", true)}
      />
    </div>
  );
}

function CanvasStageSection(p: {
  props: ResearchCanvasShellProps;
  b: ReturnType<typeof useCanvasBindings>;
}) {
  const { ui, ctrl, live, promotedRule, setPromotedRule, promoteRule } = p.b;
  const stepInitial = useFirstPaintInitial(ui.nav.step);
  return (
    <div
      className={cn(
        "w-full px-5 pb-10 pt-5 sm:px-8 lg:px-10 lg:pt-5",
        ui.focusMode ? "mx-auto max-w-4xl" : "max-w-[1440px]",
      )}
    >
      <StageTopBanner b={p.b} />
      <section className="min-h-[360px] min-w-0">
        <Suspense fallback={<div className="kanon-shimmer h-64 rounded-card" aria-busy="true" />}>
          <motion.div
            key={ui.nav.step}
            custom={ui.nav.dir}
            variants={KANON_STEP_VARIANTS}
            initial={stepInitial}
            animate="center"
          >
            <CanvasStepRenderer
              step={ui.nav.step}
              ctrl={ctrl}
              livePrice={live.quote?.effectivePrice}
              allTheses={p.props.allTheses}
              inboundCrossChecks={p.props.inboundCrossChecks}
              glossary={p.props.glossary}
              restatements={ctrl.restatements}
              promotedRule={promotedRule}
              onSyncChange={ctrl.canWrite ? ui.setSyncState : () => undefined}
              onClearPromoted={() => setPromotedRule(null)}
              onPromoteRule={promoteRule}
              onSelectStep={ui.jumpToStep}
            />
          </motion.div>
          <div className="no-print">
            <StepFooterNav activeStep={ui.nav.step} onSelectStep={ui.jumpToStep} />
          </div>
        </Suspense>
      </section>
    </div>
  );
}

export function ResearchCanvasShell(props: ResearchCanvasShellProps) {
  const b = useCanvasBindings(props);
  const { ui, ctrl, agent, actions } = b;
  const openAgent = () => ui.setModal("agent", true);
  const mobile = buildMobileChrome(ctrl.thesis, openAgent);
  return (
    <>
      <WorkbenchShell
        hideSidebar={ui.focusMode}
        mobileTitle={mobile.title}
        mobileActions={mobile.actions}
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
            onOpenAgent={openAgent}
            onOpenCommand={() => ui.setModal("cmd", true)}
            onOpenSettings={() => ui.setModal("ai", true)}
            onToggleFocus={ui.toggleFocus}
          />
        )}
      >
        <DraftOwner key={props.currentUser.id} value={ctrl.canWrite ? props.currentUser.id : null}>
          <CanvasStageSection props={props} b={b} />
        </DraftOwner>
      </WorkbenchShell>
      <CanvasOverlaysBridge
        {...{ ctrl, ui, actions, agent, currentUser: props.currentUser }}
        livePrice={b.live.quote?.effectivePrice}
        liveQuoteCurrency={b.live.quote?.currency}
        onApplyProposals={(ids) =>
          agent.applyProposals({
            proposalIds: ids,
            ctrl,
            onBeforeApply: ui.flushPending,
            onPromoteExitRule: b.promoteRule,
          })
        }
      />
    </>
  );
}
