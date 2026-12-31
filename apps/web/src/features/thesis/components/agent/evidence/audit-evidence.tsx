"use client";

import type { AgentTraceStep } from "@kanon/core";
import { cn, Input, ProvenancePopover } from "@kanon/ui";
import { IconChevronDown, IconSearch } from "@tabler/icons-react";
import { useState } from "react";
import { auditFindings, auditReference, filterFindings } from "./audit-findings";

function SourceRow({ trace }: { trace: AgentTraceStep }) {
  return (
    <li className="space-y-1.5 border-t border-hairline py-3">
      <p className="text-xs font-medium text-ink-primary">
        <span className="mr-2 font-mono text-ink-muted">T{trace.stepIndex}</span>
        {trace.label}
      </p>
      <p className="whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
        {trace.finding}
      </p>
      <p className="text-xs text-ink-muted">{trace.citation}</p>
    </li>
  );
}

function EvidenceIndex({ rows }: { rows: readonly AgentTraceStep[] }) {
  const [query, setQuery] = useState("");
  const hits = filterFindings(rows, query);
  return (
    <div className="mt-3">
      <div className="relative">
        <IconSearch
          size={14}
          stroke={1.5}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-muted"
        />
        <Input
          type="search"
          aria-label="搜索审计依据"
          value={query}
          placeholder="搜指标、来源或步骤编号"
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-9 text-xs"
        />
      </div>
      <p className="my-2 text-xs text-ink-muted" role="status">
        {query.trim() ? `找到 ${hits.length} 项` : "按核验顺序排列，T 代表工具步骤。"}
      </p>
      {hits.length ? (
        <ol className="kanon-scroll-thin max-h-72 overflow-y-auto pr-1">
          {hits.map((t) => (
            <SourceRow key={t.stepIndex} trace={t} />
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function FirstFinding({ first, running }: { first: AgentTraceStep; running: boolean }) {
  return (
    <div className="space-y-1.5 pb-1">
      <p
        data-audit-finding=""
        className={cn("text-xs leading-relaxed text-ink-secondary", !running && "line-clamp-2")}
      >
        {first.finding}
      </p>
      <p data-audit-citation="" className="text-xs text-ink-muted">
        T{first.stepIndex} · {first.citation}
      </p>
    </div>
  );
}

export function AuditEvidence({
  traces,
  running = false,
}: {
  traces: readonly AgentTraceStep[];
  running?: boolean;
}) {
  const rows = auditFindings(traces);
  const first = rows[0];
  const [expanded, setExpanded] = useState(false);
  if (!first) return null;
  return (
    <section
      aria-label="审计依据"
      data-audit-evidence={first.stepIndex}
      className="rounded-panel bg-muted/55 px-3.5 py-2.5 [overflow-wrap:anywhere]"
    >
      <button
        type="button"
        className="flex min-h-10 w-full cursor-pointer items-center gap-1.5 text-left text-xs font-medium text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-coral/60"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <span>{running ? "已取得依据" : "审计依据"}</span>
        <span className="font-figure text-ink-muted tabular-nums">{rows.length} 项</span>
        <span className="ml-auto text-ink-secondary">{expanded ? "收起" : "逐项核对"}</span>
        <IconChevronDown
          size={14}
          stroke={1.5}
          className={cn(
            "text-ink-muted transition-transform motion-reduce:transition-none",
            expanded && "rotate-180",
          )}
        />
      </button>
      {expanded ? <EvidenceIndex rows={rows} /> : <FirstFinding first={first} running={running} />}
    </section>
  );
}

export function TraceReferences({
  text,
  traces,
}: {
  text: string;
  traces: readonly AgentTraceStep[];
}) {
  const rows = auditFindings(traces);
  let cursor = 0;
  return text.split(/(\[(?:T\d{1,4}|D0)\])/g).map((part) => {
    const at = cursor;
    cursor += part.length;
    const id = part.slice(1, -1);
    if (!/^\[(?:T\d{1,4}|D0)\]$/.test(part)) return part;
    const source = auditReference(rows, id);
    const dossier = id === "D0";
    const message = dossier
      ? "本次审计读取的研究档案。历史运行可能与当前画布不同。"
      : "未保留可显示的步骤内容，需回到原始资料核对。";
    return (
      <ProvenancePopover
        key={at}
        sourceLabel={source?.label ?? (dossier ? "研究档案" : "引用待核对")}
        triggerLabel={`查看依据 ${id}`}
        rows={[{ label: id, value: source?.citation ?? (dossier ? "研究档案" : "未找到对应记录") }]}
        note={source?.finding ?? message}
        className="mx-0.5 rounded-badge bg-muted px-1 font-mono text-xs text-ink-secondary"
      >
        {id}
      </ProvenancePopover>
    );
  });
}
