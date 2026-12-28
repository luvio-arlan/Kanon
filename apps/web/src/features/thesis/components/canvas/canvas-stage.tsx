"use client";

import { Button, cn, KANON_STEP_VARIANTS, Kbd, useFirstPaintInitial } from "@kanon/ui";
import { IconFocus2 } from "@tabler/icons-react";
import { motion } from "framer-motion";
import { Suspense } from "react";
import { CanvasContextRibbon } from "../canvas-context-ribbon";
import { StepFooterNav } from "../canvas-footer-controls";
import { CanvasStepRenderer } from "../canvas-step-renderer";
import { StepDiagnosis } from "../diagnosis/step-diagnosis";
import type { CanvasBindings, ResearchCanvasShellProps } from "./canvas-bindings";

export function StageTopBanner({ b }: { b: CanvasBindings }) {
  const { ui, ctrl, live } = b;
  if (ui.focusMode) {
    return (
      <div className="no-print z-20 flex justify-end px-5 pt-3 sm:px-8 @3xl:sticky @3xl:top-0">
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
        agentDocked={b.surface.docked}
        onRetrySave={() => void ui.flushPending()}
        onOpenAgent={() => ui.setModal("agent", true)}
      />
    </div>
  );
}

interface StageProps {
  props: ResearchCanvasShellProps;
  b: CanvasBindings;
}

function ActiveStep(p: StageProps) {
  const { ui, ctrl, live, promotedRule, setPromotedRule, promoteRule } = p.b;
  const stepInitial = useFirstPaintInitial(ui.nav.step);
  return (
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
  );
}

export function CanvasStageSection(p: StageProps) {
  const { ui } = p.b;
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 pb-16 pt-8 sm:px-8 lg:px-12",
        ui.focusMode ? "max-w-4xl" : "max-w-[1480px]",
      )}
    >
      {ui.focusMode ? null : (
        <StepDiagnosis
          diagnosis={p.b.diagnosis}
          ticker={p.b.ctrl.thesis.ticker}
          activeStep={ui.nav.step}
          onAsk={p.b.askAgent}
          onSelectStep={ui.jumpToStep}
        />
      )}
      <section className="min-h-[360px] min-w-0">
        <Suspense fallback={<div className="kanon-shimmer h-64 rounded-card" aria-busy="true" />}>
          <ActiveStep {...p} />
          <div className="no-print">
            <StepFooterNav activeStep={ui.nav.step} onSelectStep={ui.jumpToStep} />
          </div>
        </Suspense>
      </section>
    </div>
  );
}
