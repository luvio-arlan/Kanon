"use client";

import { AgentStaves, Button } from "@kanon/ui";
import { IconPlayerPlay } from "@tabler/icons-react";
import type { AgentPanelProps } from "./agent-panel-props";

const AUDIT_STAGES = [
  { voice: 3, title: "各自检索", detail: "正反双方分别查财报与笔记" },
  { voice: 1, title: "交叉质询", detail: "互相指出证据不足的句子" },
  { voice: 4, title: "修订提案", detail: "逐条对照，由你决定是否写回" },
] as const;

function describeOpening(p: AgentPanelProps): string {
  const open = p.diagnosis.findings.length;
  if (open === 0) return "五维诊断没有发现冲突。可以跑一轮审计，再找找反面证据。";
  return `诊断里有 ${open} 项待核对。先问最没把握的那一条，或者跑一轮完整审计。`;
}

function AuditStages() {
  return (
    <ol className="grid gap-x-6 gap-y-3 @xl:grid-cols-3">
      {AUDIT_STAGES.map((stage) => (
        <li key={stage.title} data-voice={stage.voice} className="flex gap-3 @xl:block">
          <span
            aria-hidden="true"
            className="mt-1.5 block h-1 w-6 shrink-0 rounded-pill bg-voice @xl:mt-0 @xl:w-full"
          />
          <div className="@xl:mt-3">
            <p className="text-sm font-semibold text-ink-primary">{stage.title}</p>
            <p className="mt-0.5 text-xs text-ink-secondary">{stage.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function AgentOpening(p: AgentPanelProps) {
  return (
    <section className="kanon-hero-wash rounded-card border border-hairline px-5 py-6 @xl:px-8 @xl:py-8">
      <div className="flex items-start gap-4">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-panel bg-surface shadow-pill-active">
          <AgentStaves size={26} />
        </span>
        <div className="min-w-0">
          <h3 className="text-xl font-semibold tracking-[-0.02em] text-ink-primary @xl:text-2xl">
            质询{p.companyName}
          </h3>
          <p className="mt-1.5 max-w-[46ch] text-sm text-ink-secondary">{describeOpening(p)}</p>
        </div>
      </div>
      <div className="mt-7">
        <AuditStages />
      </div>
      {p.canWrite ? (
        <Button variant="primary" size="lg" className="mt-7" onClick={() => void p.onRun()}>
          <IconPlayerPlay size={17} stroke={1.5} />
          <span>开始投委会审计</span>
        </Button>
      ) : (
        <p className="mt-6 text-xs text-ink-muted">当前为只读权限，只能查看历史审计</p>
      )}
    </section>
  );
}
