"use client";

import type { AgentAskResponse } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import {
  IconAlertTriangle,
  IconChevronDown,
  IconFileText,
  IconInfoCircle,
  IconShieldCheck,
} from "@tabler/icons-react";
import type { ReactNode } from "react";

function VerificationGlassCard({
  issues,
  citations,
}: {
  issues: readonly string[];
  citations: readonly string[];
}) {
  const uniqueIssues = [...new Set(issues)];
  return (
    <div className="w-[min(352px,calc(100vw-2rem))] rounded-panel text-left">
      <div className="flex items-center justify-between gap-2.5 border-b border-hairline/80 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-badge bg-status-warn-soft text-status-warn">
            <IconAlertTriangle size={12} stroke={1.5} />
          </span>
          <span className="text-xs font-semibold tracking-[-0.01em] text-ink-primary">
            原文核验提示
          </span>
        </div>
        <span className="shrink-0 rounded-pill border border-status-warn/25 bg-status-warn-soft/75 px-2 py-0.5 font-figure text-xs font-medium text-status-warn tabular-nums">
          {uniqueIssues.length} 项
        </span>
      </div>
      <ul className="space-y-2 px-3.5 py-3">
        {uniqueIssues.map((issue) => (
          <li key={issue} className="flex items-start gap-2 text-xs leading-[1.6] text-ink-primary">
            <span
              aria-hidden="true"
              className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-pill bg-status-warn"
            />
            <span className="min-w-0 flex-1">{issue}</span>
          </li>
        ))}
      </ul>
      {citations.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-b-panel border-t border-hairline/70 bg-canvas/30 px-3.5 py-2">
          <span className="text-xs text-ink-muted">已对照</span>
          {citations.map((cid) => (
            <span
              key={cid}
              className="max-w-full truncate rounded-badge border border-hairline bg-surface/65 px-1.5 py-0.5 font-mono text-xs text-ink-secondary"
            >
              {cid}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function UnverifiedClaimSpan({
  text,
  issues,
  citations,
}: {
  text: string;
  issues: readonly string[];
  citations: readonly string[];
}) {
  return (
    <Tooltip
      variant="glass"
      inline
      placement="top"
      content={<VerificationGlassCard issues={issues} citations={citations} />}
      triggerClassName={cn(
        "-mx-0.5 cursor-help rounded-badge px-0.5 py-px [box-decoration-break:clone]",
        "underline decoration-status-warn/85 decoration-wavy underline-offset-[5px] [text-decoration-thickness:1.25px]",
        "transition-colors duration-150 ease-[var(--ease-kanon)]",
        "hover:bg-status-warn-soft/60 hover:decoration-status-warn",
        "focus-visible:bg-status-warn-soft/65 focus-visible:decoration-status-warn focus-visible:outline-none",
      )}
    >
      {text}
    </Tooltip>
  );
}

function markUnverifiedSentences(answer: AgentAskResponse): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const result of answer.groundingReport?.results ?? []) {
    const at = result.status === "unverified" ? answer.answer.indexOf(result.text, cursor) : -1;
    if (at < 0) continue;
    parts.push(answer.answer.slice(cursor, at));
    parts.push(
      <UnverifiedClaimSpan
        key={at}
        text={result.text}
        issues={result.issues}
        citations={result.citations}
      />,
    );
    cursor = at + result.text.length;
  }
  parts.push(answer.answer.slice(cursor));
  return parts;
}

function CitationList({ answer }: { answer: AgentAskResponse }) {
  if (answer.citations.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-ink-muted">
        <IconFileText size={13} stroke={1.5} />
        <span>引用原文 · {answer.citations.length}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {answer.citations.map((c) => {
          const excerpt = answer.evidence?.find((e) => e.citation === c);
          return excerpt ? (
            <details
              key={c}
              className="group min-w-0 max-w-full rounded-control border border-hairline bg-canvas/55 transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-surface open:w-full open:border-strong open:bg-surface open:shadow-card"
            >
              <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2.5 py-1.5 text-xs text-ink-secondary transition-colors group-hover:text-ink-primary [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 truncate font-mono">{c}</span>
                <IconChevronDown
                  size={13}
                  stroke={1.5}
                  className="ml-auto shrink-0 text-ink-muted transition-transform duration-200 ease-[var(--ease-kanon)] group-open:rotate-180"
                />
              </summary>
              <div className="border-t border-hairline px-3 py-2.5 text-xs leading-[1.75] text-ink-secondary">
                {excerpt.text}
              </div>
            </details>
          ) : (
            <span
              key={c}
              className="rounded-control border border-hairline bg-canvas/55 px-2.5 py-1.5 font-mono text-xs text-ink-muted"
            >
              {c}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function GroundingNotice({ answer }: { answer: AgentAskResponse }) {
  const report = answer.groundingReport;
  if (!report || report.totalClaims === 0) return null;
  if (report.unverifiedClaims === 0) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-status-pass">
        <IconShieldCheck size={13} stroke={1.5} className="shrink-0" />
        {report.totalClaims} 句均已对上原文数字
      </p>
    );
  }
  return (
    <p className="inline-flex items-start gap-1.5 text-xs text-status-warn">
      <IconAlertTriangle size={13} stroke={1.5} className="mt-px shrink-0" />
      <span>{report.unverifiedClaims} 句没有对上原文数字，已用波浪线标出，悬停查看原因</span>
    </p>
  );
}

export function AskAnswer({ answer }: { answer: AgentAskResponse }) {
  return (
    <div className="space-y-3.5 [overflow-wrap:anywhere]">
      {answer.fallbackReason ? (
        <p className="flex items-start gap-1.5 text-xs text-status-warn">
          <IconInfoCircle size={13} stroke={1.5} className="mt-px shrink-0" />
          <span>{answer.fallbackReason}</span>
        </p>
      ) : null}
      <div className="whitespace-pre-line text-sm leading-[1.8] text-ink-primary">
        {markUnverifiedSentences(answer)}
      </div>
      <GroundingNotice answer={answer} />
      <CitationList answer={answer} />
    </div>
  );
}
