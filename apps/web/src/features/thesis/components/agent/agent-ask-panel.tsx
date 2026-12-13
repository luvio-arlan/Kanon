"use client";

import { type AgentAskResponse, ASK_QUESTION_MAX_LENGTH } from "@kanon/core";
import { Button, Input } from "@kanon/ui";
import { IconSend } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";

const QUICK_PROMPTS = [
  "若毛利率下滑 3pct 对买点的影响？",
  "最新 10-K/Q 新增风险措辞是什么？",
  "现价隐含增速最脆弱的核心假设？",
] as const;

function AskQuickChips({
  asking,
  onSelect,
}: {
  asking: boolean;
  onSelect: (chip: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-medium text-ink-muted">投委会定向质询</span>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={asking}
            onClick={() => onSelect(chip)}
            className="cursor-pointer rounded-pill border border-hairline bg-canvas/70 px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-strong hover:text-ink-primary disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>
    </div>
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
      <span
        key={at}
        title={result.issues.join("；")}
        className="underline decoration-status-warn decoration-wavy underline-offset-4"
      >
        {result.text}
      </span>,
    );
    cursor = at + result.text.length;
  }
  parts.push(answer.answer.slice(cursor));
  return parts;
}

function AskAnswerBox({ answer }: { answer: AgentAskResponse }) {
  const report = answer.groundingReport;
  const firstIssue = report?.results.find((r) => r.status === "unverified")?.issues[0];
  return (
    <div role="status" className="space-y-2 border-t border-hairline pt-3 [overflow-wrap:anywhere]">
      {answer.fallbackReason ? (
        <p className="text-xs text-status-warn">{answer.fallbackReason}</p>
      ) : null}
      <p className="whitespace-pre-line text-sm leading-[1.7] text-ink-primary">
        {markUnverifiedSentences(answer)}
      </p>
      {report && report.unverifiedClaims > 0 ? (
        <p className="text-xs text-status-warn" title={firstIssue}>
          含 {report.unverifiedClaims} 句未通过原文数值核验{firstIssue ? `：${firstIssue}` : ""}
        </p>
      ) : null}
      {answer.citations.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 font-mono text-xs text-ink-muted">
          {answer.citations.map((c) => {
            const excerpt = answer.evidence?.find((e) => e.citation === c);
            return excerpt ? (
              <details
                key={c}
                className="min-w-0 rounded-badge border border-hairline px-2 py-1 open:w-full"
              >
                <summary className="cursor-pointer text-ink-secondary">{c}</summary>
                <p className="py-2 font-sans text-sm leading-relaxed text-ink-primary">
                  {excerpt.text}
                </p>
              </details>
            ) : (
              <span key={c}>{c}</span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function AskForm({
  question,
  asking,
  onChange,
  onSubmit,
}: {
  question: string;
  asking: boolean;
  onChange: (next: string) => void;
  onSubmit: (q: string) => void;
}) {
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(question);
      }}
    >
      <Input
        aria-label="投委会质询问题"
        maxLength={ASK_QUESTION_MAX_LENGTH}
        disabled={asking}
        value={question}
        onChange={(e) => onChange(e.target.value)}
        placeholder="输入压力测试或 SEC 原文核验问题…"
        className="min-w-0 flex-1 text-sm"
      />
      <Button
        type="submit"
        variant="titanium"
        size="sm"
        loading={asking}
        disabled={asking || question.trim().length < 4}
        className="shrink-0"
      >
        {!asking ? <IconSend size={13} stroke={1.5} /> : null}
        <span>质询</span>
      </Button>
    </form>
  );
}

export function AgentAskPanel({
  asking,
  answer,
  onAsk,
}: {
  asking: boolean;
  answer: AgentAskResponse | null;
  onAsk: (question: string) => Promise<void>;
}) {
  const [question, setQuestion] = useState("");
  const submit = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length >= 4 && !asking) await onAsk(trimmed);
  };

  return (
    <section className="space-y-3 rounded-panel border border-hairline bg-surface p-4 sm:p-5">
      <AskQuickChips
        asking={asking}
        onSelect={(chip) => {
          setQuestion(chip);
          void submit(chip);
        }}
      />
      <AskForm
        question={question}
        asking={asking}
        onChange={setQuestion}
        onSubmit={(q) => void submit(q)}
      />
      {answer ? <AskAnswerBox answer={answer} /> : null}
    </section>
  );
}
