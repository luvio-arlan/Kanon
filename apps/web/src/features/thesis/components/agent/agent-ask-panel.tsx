"use client";

import { type AgentAskResponse, ASK_QUESTION_MAX_LENGTH } from "@kanon/core";
import { AgentThinking, ComposerLoader, cn } from "@kanon/ui";
import { IconMessageQuestion, IconShieldCheck, IconSparkles, IconX } from "@tabler/icons-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { AskIcThread } from "../../hooks/use-ask-ic-thread";
import { AskAnswerBox, AskThinkingState } from "./agent-ask-answer";
import { AskThreadHistory } from "./agent-ask-thread";
import { AskErrorAlert, AskSubmitAction } from "./agent-sheet-parts";

const QUICK_PROMPTS = [
  "若毛利率下滑 3pct 对买点的影响？",
  "最新 10-K/Q 新增风险措辞是什么？",
  "现价隐含增速最脆弱的核心假设？",
] as const;

function AskStatusPill({ asking, answer }: { asking: boolean; answer: AgentAskResponse | null }) {
  if (asking) return <AgentThinking variant="wave" label="核验推演中" />;
  const report = answer?.groundingReport;
  if (!report || report.totalClaims === 0) return null;
  if (report.unverifiedClaims > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-pill border border-status-warn/25 bg-status-warn-soft/50 px-2.5 py-0.5 text-xs font-medium text-status-warn">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-status-warn" />
        <span>{report.unverifiedClaims} 处待核验</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-pill border border-status-pass/25 bg-status-pass-soft/50 px-2.5 py-0.5 text-xs font-medium text-status-pass">
      <IconShieldCheck size={12} stroke={1.5} />
      <span>数值已核验</span>
    </span>
  );
}

function AskQuickChips({
  asking,
  activeQuestion,
  onSelect,
}: {
  asking: boolean;
  activeQuestion: string;
  onSelect: (chip: string) => void;
}) {
  const normalized = activeQuestion.trim();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-ink-muted">
        <IconSparkles size={12} stroke={1.5} />
        <span>推荐质询</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((chip) => {
          const selected = normalized === chip;
          return (
            <button
              key={chip}
              type="button"
              disabled={asking}
              aria-pressed={selected}
              onClick={() => onSelect(chip)}
              className={cn(
                "group inline-flex cursor-pointer items-center gap-1.5 rounded-pill border px-3 py-1.5 text-left text-xs",
                "transition-[background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)]",
                "disabled:pointer-events-none disabled:opacity-45",
                selected
                  ? "border-accent-coral/45 bg-accent-coral-soft/45 font-medium text-ink-primary shadow-pill-active"
                  : "border-hairline bg-canvas/70 text-ink-secondary hover:border-strong hover:bg-surface hover:text-ink-primary hover:shadow-button",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-pill transition-colors duration-150",
                  selected ? "bg-accent-coral" : "bg-ink-muted/45 group-hover:bg-ink-secondary",
                )}
              />
              <span>{chip}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AskPanelHeader({ asking, answer }: { asking: boolean; answer: AgentAskResponse | null }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-3.5 sm:px-6">
      <div className="flex items-center gap-2">
        <IconMessageQuestion size={15} stroke={1.5} className="shrink-0 text-ink-muted" />
        <span className="text-xs font-medium text-ink-primary">投委会定向质询</span>
      </div>
      <AskStatusPill asking={asking} answer={answer} />
    </div>
  );
}

function ClearQuestionButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="清空质询问题"
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-item text-ink-muted transition-colors duration-150 hover:bg-muted/80 hover:text-ink-primary"
    >
      <IconX size={14} stroke={1.5} />
    </button>
  );
}

const FORM_TRAY_CLS = cn(
  "flex items-center gap-1.5 rounded-control border border-hairline bg-canvas/65 p-1.5 pl-3.5 shadow-input",
  "transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-kanon)]",
  "hover:border-strong hover:bg-canvas/85",
  "focus-within:border-accent-coral/70 focus-within:bg-surface focus-within:ring-[3px] focus-within:ring-accent-coral-soft",
);

interface AskFormProps {
  question: string;
  asking: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (next: string) => void;
  onSubmit: (q: string) => void;
  onCancel?: () => void;
}

function AskForm({ question, asking, inputRef, onChange, onSubmit, onCancel }: AskFormProps) {
  const ready = !asking && question.trim().length >= 4;
  return (
    <form
      className={cn(FORM_TRAY_CLS, asking && "opacity-75")}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(question);
      }}
    >
      <input
        ref={inputRef}
        type="text"
        aria-label="投委会质询问题"
        maxLength={ASK_QUESTION_MAX_LENGTH}
        disabled={asking}
        value={question}
        onChange={(e) => onChange(e.target.value)}
        placeholder="输入压力测试或 SEC 原文核验问题…"
        className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-ink-primary placeholder:text-ink-muted/80 focus-visible:outline-none disabled:cursor-not-allowed"
      />
      {question.length > 0 && !asking ? (
        <ClearQuestionButton
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        />
      ) : null}
      <AskSubmitAction asking={asking} ready={ready} onCancel={onCancel} />
    </form>
  );
}

function useConsumePrefill(
  { prefill, onPrefillConsumed }: Pick<AskIcThread, "prefill" | "onPrefillConsumed">,
  setQuestion: (next: string) => void,
  inputRef: RefObject<HTMLInputElement | null>,
) {
  useEffect(() => {
    if (!prefill) return;
    setQuestion(prefill);
    onPrefillConsumed();
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [prefill, onPrefillConsumed, setQuestion, inputRef]);
}

export function AgentAskPanel(p: AskIcThread) {
  const [question, setQuestion] = useState("");
  const [askedQuestion, setAskedQuestion] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useConsumePrefill(p, setQuestion, inputRef);
  const submit = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 4 || p.asking) return;
    setAskedQuestion(trimmed);
    if (await p.onAsk(trimmed)) setQuestion("");
  };
  const selectChip = (chip: string) => {
    setQuestion(chip);
    inputRef.current?.focus();
  };
  return (
    <ComposerLoader active={p.asking} radius={14}>
      <section className="kanon-surface-specular rounded-panel border border-hairline bg-surface">
        <AskPanelHeader asking={p.asking} answer={p.answer} />
        <AskThreadHistory turns={p.thread} disabled={p.asking} onReset={p.onReset} />
        <div className="space-y-3.5 px-5 py-4 sm:px-6">
          <AskQuickChips asking={p.asking} activeQuestion={question} onSelect={selectChip} />
          <AskForm
            question={question}
            asking={p.asking}
            inputRef={inputRef}
            onChange={setQuestion}
            onCancel={p.onCancel}
            onSubmit={(q) => void submit(q)}
          />
          <AskErrorAlert error={p.error} />
        </div>
        {p.asking ? (
          <AskThinkingState question={askedQuestion} />
        ) : p.answer ? (
          <AskAnswerBox
            answer={p.answer}
            askedQuestion={askedQuestion}
            currentQuestion={question}
          />
        ) : null}
      </section>
    </ComposerLoader>
  );
}
