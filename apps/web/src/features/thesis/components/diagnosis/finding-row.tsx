"use client";

import { type DiagnosisFinding, getResearchStepMeta } from "@kanon/core";
import { AgentStaves, Button, cn } from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
import { diagnosisStateTone, formatBasisValue } from "@/shared/components/diagnosis-state";

function FindingDetail({ finding, ticker }: { finding: DiagnosisFinding; ticker: string }) {
  return (
    <dl className="mt-2.5 grid gap-x-8 gap-y-2 text-xs @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <dt className="text-ink-muted">依据</dt>
        <dd className="mt-0.5 space-y-0.5 text-ink-secondary">
          {finding.basis.map((b) => (
            <div key={b.label}>
              {b.label}{" "}
              <span className="font-figure text-ink-primary tabular-nums">
                {formatBasisValue(b, ticker)}
              </span>
            </div>
          ))}
          <div className="text-ink-muted">来源：{finding.source}</div>
        </dd>
      </div>
      <div>
        <dt className="text-ink-muted">下一步核对</dt>
        <dd className="mt-0.5 leading-relaxed text-ink-secondary">{finding.nextCheck}</dd>
      </div>
    </dl>
  );
}

export function FindingRow(p: {
  finding: DiagnosisFinding;
  ticker: string;
  severityLabel: string;
  detailed: boolean;
  onAsk: () => void;
  onJump?: () => void;
}) {
  return (
    <li className="flex items-start gap-4 py-2.5">
      <span
        className={cn(
          "mt-1.5 w-14 shrink-0 whitespace-nowrap text-xs font-medium",
          diagnosisStateTone(p.finding.severity),
        )}
      >
        {p.severityLabel}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p className="text-sm text-ink-primary">{p.finding.title}</p>
        {p.detailed ? <FindingDetail finding={p.finding} ticker={p.ticker} /> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {p.onJump ? (
          <Button variant="ghost" size="xs" onClick={p.onJump}>
            <span>{getResearchStepMeta(p.finding.step).short}</span>
            <IconArrowRight size={13} stroke={1.5} />
          </Button>
        ) : null}
        <AskFinding title={p.finding.title} onAsk={p.onAsk} />
      </div>
    </li>
  );
}

export function AskFinding(p: { title: string; onAsk: () => void }) {
  return (
    <Button
      variant="ghost"
      size="xs"
      className="shrink-0"
      onClick={p.onAsk}
      aria-label={`就「${p.title}」追问`}
    >
      <AgentStaves size={14} />
      <span>追问</span>
    </Button>
  );
}
