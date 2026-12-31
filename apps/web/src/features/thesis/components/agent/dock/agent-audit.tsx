"use client";

import { Button } from "@kanon/ui";
import { IconPlayerStop, IconRefresh } from "@tabler/icons-react";
import { AgentBriefingCard, AgentStreamingCard } from "../agent-briefing";
import { AgentHistoryBar } from "../agent-history-bar";
import { AgentTraceLogSection } from "../agent-trace-log";
import { AuditEvidence } from "../evidence/audit-evidence";
import { ProposalReview } from "../review/proposal-review";
import { AgentOpening } from "./agent-opening";
import type { AgentPanelProps } from "./agent-panel-props";

function AuditError({ error, onRun }: { error: string; onRun: () => Promise<void> }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 text-sm text-status-fail">
      <span>{error}</span>
      <Button variant="ghost" size="xs" onClick={() => void onRun()}>
        <IconRefresh size={13} stroke={1.5} />
        <span>重试</span>
      </Button>
    </div>
  );
}

function RunningAudit(p: AgentPanelProps) {
  return (
    <section className="space-y-4">
      <AuditEvidence traces={p.traces} running />
      <AgentTraceLogSection
        traces={p.traces}
        running
        hasPartial={Boolean(p.partial)}
        hasBriefing={false}
      />
      {p.partial ? <AgentStreamingCard partial={p.partial} /> : null}
      <Button variant="outline" size="xs" onClick={p.onStop}>
        <IconPlayerStop size={13} stroke={1.5} />
        <span>停止审计</span>
      </Button>
    </section>
  );
}

export function AgentAudit(p: AgentPanelProps) {
  if (p.running && !p.briefing) return <RunningAudit {...p} />;
  const error = p.runError ? <AuditError error={p.runError} onRun={p.onRun} /> : null;
  if (!p.briefing) {
    return (
      <div className="space-y-4">
        {error}
        <AgentOpening {...p} />
      </div>
    );
  }
  return (
    <section aria-label="审计结论" className="space-y-5">
      {error}
      <AgentHistoryBar
        runs={p.runsHistory}
        activeRunId={p.activeRunId}
        canDelete={p.canWrite}
        onSelect={p.onSelectRun}
        onDelete={p.onDeleteRun}
        onRerun={p.canWrite ? p.onRun : undefined}
      />
      <AgentBriefingCard
        key={p.activeRunId}
        briefing={p.briefing}
        livePrice={p.livePrice}
        currency={p.currency}
      />
      <ProposalReview
        key={`review-${p.activeRunId}`}
        proposals={p.briefing.proposals}
        businessFilter={p.businessFilter}
        appliedIds={p.appliedIds}
        canWrite={p.canWrite}
        onApply={p.onApplyProposals}
        onSelectStep={p.onSelectStep}
      />
      {p.traces.length > 0 ? (
        <AgentTraceLogSection traces={p.traces} running={false} hasBriefing collapsedByDefault />
      ) : null}
    </section>
  );
}
