"use client";

import type {
  AgentAskResponse,
  AgentBriefing,
  AgentPartialSynthesis,
  AgentTraceStep,
  SavedAgentRun,
} from "@kanon/core";
import { Button, cn, KanonMark, Sheet } from "@kanon/ui";
import { IconPlayerPlay, IconPlayerStop, IconSparkles } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { AgentAskPanel } from "./agent/agent-ask-panel";
import { AgentHistoryBar } from "./agent/agent-history-bar";
import { AgentProposalsSection } from "./agent/agent-proposals-section";
import { AgentBriefingCard, AgentStreamingCard } from "./agent-briefing-card";
import { AgentTraceLogSection } from "./agent-trace-log";

export interface AgentResearchSheetProps {
  open: boolean;
  ticker: string;
  companyName: string;
  running: boolean;
  asking: boolean;
  askAnswer: AgentAskResponse | null;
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

function AgentEmptyState({ onRun }: { onRun: () => Promise<void> }) {
  return (
    <div className="kanon-surface-specular flex min-h-[340px] flex-col items-center justify-center rounded-panel border border-hairline bg-surface px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-pill border border-hairline bg-canvas shadow-button">
        <KanonMark size={20} accent />
      </div>
      <h3 className="mt-5 text-base font-semibold tracking-[-0.015em] text-ink-primary">
        投委会深度审计
      </h3>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-secondary">
        交叉核验财务法证、隐含预期与多空分歧，生成可一键写入的修订提案。
      </p>
      <div className="mt-6">
        <Button variant="primary" size="md" onClick={() => void onRun()}>
          <IconPlayerPlay size={14} stroke={1.5} />
          <span>开始审计</span>
        </Button>
      </div>
    </div>
  );
}

function buildBriefingSections(props: AgentResearchSheetProps) {
  const ask = (
    <AgentAskPanel asking={props.asking} answer={props.askAnswer} onAsk={props.onAskIc} />
  );
  const proposals =
    props.briefing && props.briefing.proposals.length > 0 ? (
      <AgentProposalsSection
        proposals={props.briefing.proposals}
        appliedIds={props.appliedIds}
        onApplyProposals={props.onApplyProposals}
      />
    ) : null;
  const briefingCard = props.briefing ? (
    <AgentBriefingCard briefing={props.briefing} livePrice={props.livePrice} />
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
      <AgentHistoryBar
        runs={props.runsHistory}
        activeRunId={props.activeRunId}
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
        <AgentEmptyState onRun={props.onRun} />
        <AgentAskPanel asking={props.asking} answer={props.askAnswer} onAsk={props.onAskIc} />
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

function AgentSheetFooter(p: {
  running: boolean;
  hasRun: boolean;
  expanded: boolean;
  onRun: () => Promise<void>;
  onStop: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2",
        p.expanded && "mx-auto max-w-[1200px]",
      )}
    >
      {p.running ? (
        <Button variant="outline" size="sm" onClick={p.onStop}>
          <IconPlayerStop size={14} stroke={1.5} />
          <span>停止审计</span>
        </Button>
      ) : p.hasRun ? (
        <Button variant="titanium" size="sm" onClick={() => void p.onRun()}>
          <IconSparkles size={14} stroke={1.5} />
          <span>重新审计</span>
        </Button>
      ) : (
        <span aria-hidden="true" />
      )}
      <Button variant="outline" size="sm" onClick={p.onClose}>
        关闭
      </Button>
    </div>
  );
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
