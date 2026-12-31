"use client";

import type { AgentAskResponse, AgentTraceStep } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { IconAlertTriangle, IconShieldCheck } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { TraceReferences } from "./audit-evidence";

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

type Report = AgentAskResponse["groundingReport"];

export function GroundedText({
  text,
  report,
  traces,
}: {
  text: string;
  report: Report;
  traces?: readonly AgentTraceStep[];
}) {
  const render = (value: string, from: number) =>
    traces ? <TraceReferences key={`ref-${from}`} text={value} traces={traces} /> : value;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const result of report?.results ?? []) {
    const at = result.status === "unverified" ? text.indexOf(result.text, cursor) : -1;
    if (at < 0) continue;
    parts.push(render(text.slice(cursor, at), cursor));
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
  parts.push(render(text.slice(cursor), cursor));
  return parts;
}

export function GroundingNotice({
  report,
  showSentences = false,
}: {
  report: Report;
  showSentences?: boolean;
}) {
  if (!report || report.totalClaims === 0) return null;
  if (report.unverifiedClaims === 0) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-status-pass">
        <IconShieldCheck size={13} stroke={1.5} className="shrink-0" />
        {report.totalClaims} 句数值与所引依据匹配
      </p>
    );
  }
  const unique = new Map(
    report.results.filter((r) => r.status === "unverified").map((r) => [JSON.stringify(r), r]),
  );
  const issues = [
    ...new Set(report.results.filter((r) => r.status === "unverified").flatMap((r) => r.issues)),
  ];
  return (
    <details className="text-xs leading-relaxed text-status-warn">
      <summary className="cursor-pointer py-1">
        {report.unverifiedClaims} 句待核验，展开查看原因
      </summary>
      {showSentences ? (
        <div className="space-y-3 py-2">
          {[...unique].map(([id, r]) => (
            <div key={id}>
              <p className="text-ink-secondary">{r.text}</p>
              <p className="mt-1">{[...new Set(r.issues)].join(" · ")}</p>
            </div>
          ))}
        </div>
      ) : (
        <ul className="ml-4 mt-2 list-disc space-y-1">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </details>
  );
}
