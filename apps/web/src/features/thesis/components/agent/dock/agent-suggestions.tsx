"use client";

import {
  DIAGNOSIS_DIMENSION_LABEL,
  type DiagnosisDimension,
  type ThesisDiagnosis,
} from "@kanon/core";
import { cn } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import type { CSSProperties } from "react";
import { DIAGNOSIS_VOICE } from "@/shared/components/diagnosis-state";

interface Suggestion {
  question: string;
  dimension: DiagnosisDimension;
  fromDiagnosis: boolean;
}

const QUICK_PROMPTS: readonly Suggestion[] = [
  { question: "若毛利率下滑 3pct 对买点的影响？", dimension: "valuation", fromDiagnosis: false },
  { question: "最新 10-K/Q 新增风险措辞是什么？", dimension: "evidence", fromDiagnosis: false },
  { question: "现价隐含增速最脆弱的核心假设？", dimension: "judgement", fromDiagnosis: false },
];

const MAX_DIAGNOSIS_PROMPTS = 3;

function buildSuggestions(diagnosis: ThesisDiagnosis): Suggestion[] {
  const fromFindings = diagnosis.findings.slice(0, MAX_DIAGNOSIS_PROMPTS).map((f) => ({
    question: f.question,
    dimension: f.dimension,
    fromDiagnosis: true,
  }));
  return [...fromFindings, ...QUICK_PROMPTS];
}

function SuggestionCard(p: {
  suggestion: Suggestion;
  order: number;
  selected: boolean;
  onStage: (question: string) => void;
}) {
  const { question, dimension, fromDiagnosis } = p.suggestion;
  return (
    <li
      data-voice={DIAGNOSIS_VOICE[dimension]}
      style={{ "--voice": p.order } as CSSProperties}
      className="kanon-voice"
    >
      <button
        type="button"
        aria-pressed={p.selected}
        onClick={() => p.onStage(question)}
        className={cn(
          "kanon-lift group flex h-full w-full cursor-pointer flex-col justify-between gap-4 rounded-card border px-4 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-voice",
          p.selected ? "border-voice bg-voice-soft" : "border-hairline bg-surface",
        )}
      >
        <span className="text-sm font-medium leading-relaxed text-ink-primary">{question}</span>
        <span className="flex items-center justify-between gap-2 text-xs font-medium text-voice">
          <span>
            {fromDiagnosis ? "来自" : ""}
            {DIAGNOSIS_DIMENSION_LABEL[dimension]}
            {fromDiagnosis ? "诊断" : ""}
          </span>
          <IconArrowUpRight
            size={16}
            stroke={1.5}
            className="transition-transform duration-200 ease-[var(--ease-kanon)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </span>
      </button>
    </li>
  );
}

export function AgentSuggestions(p: {
  diagnosis: ThesisDiagnosis;
  draft: string;
  onStage: (question: string) => void;
}) {
  return (
    <section aria-label="推荐质询">
      <h3 className="text-sm font-semibold text-ink-primary">可以从这里问起</h3>
      <ul className="mt-3 grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-3">
        {buildSuggestions(p.diagnosis).map((suggestion, index) => (
          <SuggestionCard
            key={suggestion.question}
            suggestion={suggestion}
            order={index + 2}
            selected={p.draft.trim() === suggestion.question}
            onStage={p.onStage}
          />
        ))}
      </ul>
    </section>
  );
}
