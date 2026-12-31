"use client";

import { Button, cn, Kbd } from "@kanon/ui";
import { IconFocus2 } from "@tabler/icons-react";
import { useLayoutEffect, useRef, useState } from "react";
import { StepAddendumProvider } from "@/shared/components/step-header";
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
        onToggleFocus={ui.toggleFocus}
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

function useStepScrollReset(step: number) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useLayoutEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    ref.current?.closest("main")?.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);
  return ref;
}

function ActiveStep(p: StageProps) {
  const { ui, ctrl, live, promotedRule, setPromotedRule, promoteRule } = p.b;
  const stepRef = useStepScrollReset(ui.nav.step);
  return (
    <div key={ui.nav.step} ref={stepRef}>
      <CanvasStepRenderer
        step={ui.nav.step}
        ctrl={ctrl}
        quote={live.quote}
        allTheses={p.props.allTheses}
        inboundCrossChecks={p.props.inboundCrossChecks}
        glossary={p.props.glossary}
        restatements={ctrl.restatements}
        promotedRule={promotedRule}
        onSyncChange={ctrl.canWrite ? ui.setSyncState : () => undefined}
        onClearPromoted={() => setPromotedRule(null)}
        onAsk={p.b.askAgent}
        onPromoteRule={promoteRule}
        onSelectStep={ui.jumpToStep}
      />
    </div>
  );
}

export function CanvasStageSection(p: StageProps) {
  const { ui } = p.b;
  const [diagnosisExpanded, setDiagnosisExpanded] = useState(false);
  const diagnosis = ui.focusMode ? null : (
    <StepDiagnosis
      diagnosis={p.b.diagnosis}
      price={{
        quote: p.b.live.quote,
        settled: p.b.live.settled,
        reference: p.b.ctrl.thesis.currentPrice,
      }}
      ticker={p.b.ctrl.thesis.ticker}
      activeStep={ui.nav.step}
      expanded={diagnosisExpanded}
      onToggle={() => setDiagnosisExpanded((v) => !v)}
      onAsk={p.b.askAgent}
      onSelectStep={ui.jumpToStep}
    />
  );
  return (
    <div
      className={cn(
        "mx-auto w-full px-5 pb-16 pt-8 sm:px-8 lg:px-12",
        ui.focusMode ? "max-w-4xl" : "max-w-[1480px]",
      )}
    >
      <section className="min-h-[360px] min-w-0">
        <StepAddendumProvider value={diagnosis}>
          <ActiveStep {...p} />
        </StepAddendumProvider>
        <div className="no-print">
          <StepFooterNav activeStep={ui.nav.step} onSelectStep={ui.jumpToStep} />
        </div>
      </section>
    </div>
  );
}
