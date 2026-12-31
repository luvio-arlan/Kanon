"use client";

import type { AgentAskResponse } from "@kanon/core";
import { IconChevronDown, IconExternalLink, IconFileText } from "@tabler/icons-react";

function SecLink({ url }: { url: string }) {
  return (
    <a
      className="kanon-hit-area mt-2 inline-flex min-h-7 items-center gap-1 font-medium text-ink-primary underline underline-offset-4"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      打开 SEC 原文
      <IconExternalLink size={13} stroke={1.5} />
    </a>
  );
}

export function CitationList({ answer }: { answer: AgentAskResponse }) {
  if (answer.citations.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-ink-muted">
        <IconFileText size={13} stroke={1.5} />
        <span>核对依据 · {answer.citations.length}</span>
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
                <span className="min-w-0 truncate font-mono group-open:whitespace-normal group-open:[overflow-wrap:anywhere]">
                  {c}
                </span>
                <IconChevronDown
                  size={13}
                  stroke={1.5}
                  className="ml-auto shrink-0 text-ink-muted transition-transform duration-200 ease-[var(--ease-kanon)] group-open:rotate-180"
                />
              </summary>
              <div className="border-t border-hairline px-3 py-2.5 text-xs leading-[1.75] text-ink-secondary">
                <p className="whitespace-pre-line">{excerpt.text}</p>
                {excerpt.url ? <SecLink url={excerpt.url} /> : null}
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
