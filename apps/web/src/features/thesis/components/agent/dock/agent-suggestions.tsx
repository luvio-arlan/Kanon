"use client";

import { DIAGNOSIS_DIMENSION_LABEL, type ThesisDiagnosis } from "@kanon/core";
import { cn } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";

const QUICK_PROMPTS = [
  "若毛利率下滑 3pct 对买点的影响？",
  "最新 10-K/Q 新增风险措辞是什么？",
  "现价隐含增速最脆弱的核心假设？",
] as const;

const MAX_DIAGNOSIS_PROMPTS = 3;

interface Suggestion {
  question: string;
  origin?: string;
}

function buildSuggestions(diagnosis: ThesisDiagnosis): Suggestion[] {
  const fromFindings = diagnosis.findings.slice(0, MAX_DIAGNOSIS_PROMPTS).map((f) => ({
    question: f.question,
    origin: DIAGNOSIS_DIMENSION_LABEL[f.dimension],
  }));
  return [...fromFindings, ...QUICK_PROMPTS.map((question) => ({ question }))];
}

export function AgentSuggestions(p: {
  diagnosis: ThesisDiagnosis;
  draft: string;
  onStage: (question: string) => void;
}) {
  const suggestions = buildSuggestions(p.diagnosis);
  return (
    <section aria-label="推荐质询">
      <h3 className="text-xs text-ink-muted">可以从这里问起</h3>
      <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
        {suggestions.map(({ question, origin }) => {
          const selected = p.draft.trim() === question;
          return (
            <li key={question}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => p.onStage(question)}
                className={cn(
                  "group flex w-full cursor-pointer items-start justify-between gap-3 py-2.5 text-left text-sm leading-relaxed transition-colors duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
                  selected ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                <span className="min-w-0">
                  {question}
                  {origin ? (
                    <span className="ml-2 whitespace-nowrap text-xs text-ink-muted">
                      来自{origin}诊断
                    </span>
                  ) : null}
                </span>
                <IconArrowUpRight
                  size={14}
                  stroke={1.5}
                  className={cn(
                    "mt-1 shrink-0 transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5",
                    selected ? "text-accent-coral" : "text-ink-muted",
                  )}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
