"use client";

import { Button } from "@kanon/ui";
import { IconPlayerPlay, IconPlayerStop, IconRefresh } from "@tabler/icons-react";
import { AgentBriefingCard, AgentStreamingCard } from "../agent-briefing";
import { AgentHistoryBar } from "../agent-history-bar";
import { AgentTraceLogSection } from "../agent-trace-log";
import type { AgentPanelProps } from "./agent-panel-props";
import { ProposalReview } from "./proposal-review";

function AuditIntro({ canWrite, onRun }: Pick<AgentPanelProps, "canWrite" | "onRun">) {
  return (
    <section className="rounded-panel bg-muted px-4 py-4">
      <h3 className="text-sm font-semibold text-ink-primary">投委会审计</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
        正反双方各自检索财报与笔记，交叉质询后给出结论和可采纳的修订提案。
      </p>
      {canWrite ? (
        <Button variant="primary" size="sm" className="mt-3.5" onClick={() => void onRun()}>
          <IconPlayerPlay size={14} stroke={1.5} />
          <span>开始审计</span>
        </Button>
      ) : (
        <p className="mt-3 text-xs text-ink-muted">当前为只读权限，只能查看历史审计</p>
      )}
    </section>
  );
}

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
        <AuditIntro canWrite={p.canWrite} onRun={p.onRun} />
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
      <AgentBriefingCard briefing={p.briefing} livePrice={p.livePrice} currency={p.currency} />
      <ProposalReview
        proposals={p.briefing.proposals}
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
