"use client";

import type { AgentAskResponse } from "@kanon/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { ComparisonTable } from "@/shared/components/financial/comparison-table";
import { CitationList } from "./ask-citations";
import { AgentPrice } from "./evidence/agent-price";
import { GroundedText, GroundingNotice } from "./evidence/grounded-text";

export function AskAnswer({ answer }: { answer: AgentAskResponse }) {
  const local = answer.engine === "grounded-local";
  const report = answer.comparison;
  const label = local ? (report ? "本地测算" : "本地证据") : "模型回答";
  return (
    <div className="space-y-3.5 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
        <span>{label}</span>
        {answer.localOnly ? <span>· 限本地使用</span> : null}
        {report && !local ? <span>· 表格由本地财报数据计算</span> : null}
      </div>
      {answer.priceEvidence ? <AgentPrice origin="问答" evidence={answer.priceEvidence} /> : null}
      {answer.fallbackReason ? (
        <p className="flex items-start gap-1.5 text-xs text-status-warn">
          <IconInfoCircle size={13} stroke={1.5} className="mt-px shrink-0" />
          <span>{answer.fallbackReason}</span>
        </p>
      ) : null}
      <div className="whitespace-pre-line text-sm leading-[1.8] text-ink-primary">
        {local && report ? (
          <>
            {report.finding}
            {report.nextCheck}
          </>
        ) : (
          <GroundedText text={answer.answer} report={answer.groundingReport} />
        )}
      </div>
      <GroundingNotice report={answer.groundingReport} />
      {report ? <ComparisonTable report={report} /> : null}
      <CitationList answer={answer} />
    </div>
  );
}
