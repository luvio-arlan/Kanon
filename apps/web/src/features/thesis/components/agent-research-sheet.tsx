"use client";

import type {
  AgentAskResponse,
  AgentBriefing,
  AgentPartialSynthesis,
  AgentTraceStep,
  SavedAgentRun,
} from "@kanon/core";
import { cn, Sheet } from "@kanon/ui";
import { useEffect, useState } from "react";
import { AgentAskPanel } from "./agent/agent-ask-panel";
import { AgentHistoryBar } from "./agent/agent-history-bar";
import { AgentProposalsSection } from "./agent/agent-proposals-section";
import { AgentEmptyState, AgentRunErrorBanner, AgentSheetFooter } from "./agent/agent-sheet-parts";
import { AgentBriefingCard, AgentStreamingCard } from "./agent-briefing-card";
import { AgentTraceLogSection } from "./agent-trace-log";

export interface AgentResearchSheetProps {
  open: boolean;
  ticker: string;
  companyName: string;
  currency?: string;
  canWrite?: boolean;
  running: boolean;
  runError?: string | null;
  asking: boolean;
  askAnswer: AgentAskResponse | null;
  askError?: string | null;
  activeRunId: string | null;
  runsHistory: readonly SavedAgentRun[];
  traces: readonly AgentTraceStep[];
  partial?: AgentPartialSynthesis | null;
  briefing: AgentBriefing | null;
  livePrice?: number;
  appliedIds: readonly string[];
  onOpenChange: (open: boolean) => void;
  onRun: () => Promise<void>;
  onStop: () => void;
  onAskIc: (question: string) => Promise<void>;
  onCancelAsk?: () => void;
  onSelectRun: (runId: string) => void;
  onDeleteRun: (runId: string) => Promise<boolean>;
  onApplyProposals: (proposalIds: readonly string[]) => Promise<void>;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

function useFullscreenKeybind(open: boolean, onToggle: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key !== "f" && event.key !== "F") return;
      if (isEditableElement(event.target)) return;
      event.preventDefault();
      onToggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onToggle]);
}

function buildBriefingSections(props: AgentResearchSheetProps) {
  const ask = (
    <AgentAskPanel
      asking={props.asking}
      answer={props.askAnswer}
      error={props.askError}
      onAsk={props.onAskIc}
      onCancel={props.onCancelAsk}
    />
  );
  const proposals =
    props.briefing && props.briefing.proposals.length > 0 ? (
      <AgentProposalsSection
        proposals={props.briefing.proposals}
        appliedIds={props.appliedIds}
        canWrite={props.canWrite}
        onApplyProposals={props.onApplyProposals}
      />
    ) : null;
  const briefingCard = props.briefing ? (
    <AgentBriefingCard
      briefing={props.briefing}
      livePrice={props.livePrice}
      currency={props.currency}
    />
  ) : null;
  const trail =
    props.traces.length > 0 ? (
      <AgentTraceLogSection
        traces={props.traces}
        running={false}
        hasBriefing={Boolean(props.briefing)}
        collapsedByDefault
      />
    ) : null;

  return { ask, proposals, briefingCard, trail };
}

function CompletedBriefingBody(props: AgentResearchSheetProps & { expanded: boolean }) {
  const { ask, proposals, briefingCard, trail } = buildBriefingSections(props);

  return (
    <div className={cn("space-y-4", props.expanded && "mx-auto max-w-[1200px]")}>
      <AgentRunErrorBanner
        error={props.runError ?? null}
        canWrite={props.canWrite}
        onRetry={props.onRun}
      />
      <AgentHistoryBar
        runs={props.runsHistory}
        activeRunId={props.activeRunId}
        canDelete={props.canWrite}
        onSelect={props.onSelectRun}
        onDelete={props.onDeleteRun}
      />
      <div
        className={cn(
          props.expanded
            ? "grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.85fr)]"
            : "space-y-4",
        )}
      >
        <div className="space-y-4">
          {briefingCard}
          {props.expanded ? trail : null}
        </div>
        <div className={cn("space-y-4", props.expanded && "xl:sticky xl:top-0")}>
          {proposals}
          {ask}
          {!props.expanded ? trail : null}
        </div>
      </div>
    </div>
  );
}

function SheetBody(props: AgentResearchSheetProps & { expanded: boolean }) {
  if (props.traces.length === 0 && !props.running && !props.briefing) {
    return (
      <div className={cn("space-y-4", props.expanded && "mx-auto max-w-[680px] py-6")}>
        <AgentRunErrorBanner
          error={props.runError ?? null}
          canWrite={props.canWrite}
          onRetry={props.onRun}
        />
        <AgentEmptyState canWrite={props.canWrite} onRun={props.onRun} />
        <AgentAskPanel
          asking={props.asking}
          answer={props.askAnswer}
          error={props.askError}
          onAsk={props.onAskIc}
          onCancel={props.onCancelAsk}
        />
      </div>
    );
  }
  if (props.running && !props.briefing) {
    return (
      <div className={cn("space-y-4", props.expanded && "mx-auto max-w-[700px] py-4")}>
        <AgentTraceLogSection
          traces={props.traces}
          running
          hasPartial={Boolean(props.partial)}
          hasBriefing={false}
        />
        {props.partial ? <AgentStreamingCard partial={props.partial} /> : null}
      </div>
    );
  }
  return <CompletedBriefingBody {...props} />;
}

export function AgentResearchSheet(props: AgentResearchSheetProps) {
  const [expanded, setExpanded] = useState(false);
  useFullscreenKeybind(props.open, () => setExpanded((v) => !v));
  const hasRun = props.traces.length > 0 || Boolean(props.briefing) || props.running;

  return (
    <Sheet
      open={props.open}
      onOpenChange={(next) => {
        if (!next) setExpanded(false);
        props.onOpenChange(next);
      }}
      title={`投委会审计 · ${props.companyName}`}
      headerMeta={
        <span className="inline-flex items-center gap-1.5 rounded-badge border border-hairline bg-canvas px-2 py-0.5 font-mono text-xs text-ink-muted">
          {props.running ? (
            <span
              aria-hidden="true"
              className="kanon-session-dot h-1.5 w-1.5 rounded-pill bg-accent-coral"
            />
          ) : null}
          <span>{props.ticker}</span>
        </span>
      }
      size="lg"
      expandable
      expanded={expanded}
      onExpandedChange={setExpanded}
      footer={
        <AgentSheetFooter
          running={props.running}
          hasRun={hasRun}
          canWrite={props.canWrite}
          expanded={expanded}
          onRun={props.onRun}
          onStop={props.onStop}
          onClose={() => props.onOpenChange(false)}
        />
      }
    >
      <SheetBody {...props} expanded={expanded} />
    </Sheet>
  );
}
