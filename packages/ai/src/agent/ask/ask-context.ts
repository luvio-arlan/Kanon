import type { AskTurn } from "@kanon/core";
import { wrapUntrustedEvidence } from "../../copilot/safe-provider-fetch";

const FOLLOW_UP_RE = /^(?:那|那么|如果|再|还有|换成|改成|同样|也|what about|and |how about|if )/i;
const SHORT_FOLLOW_UP_LENGTH = 24;

export function isFollowUpQuestion(question: string, history: readonly AskTurn[] = []): boolean {
  if (history.length === 0) return false;
  const q = question.trim();
  return q.length <= SHORT_FOLLOW_UP_LENGTH || FOLLOW_UP_RE.test(q) || /呢[？?]?$/.test(q);
}

export function priorQuestion(history: readonly AskTurn[] = []): string | undefined {
  return history.at(-1)?.question;
}

export function contextualAskQuery(question: string, history: readonly AskTurn[] = []): string {
  const prior = priorQuestion(history);
  return prior && isFollowUpQuestion(question, history) ? `${prior} ${question}` : question;
}

export function formatAskHistory(history: readonly AskTurn[] = []): string {
  if (history.length === 0) return "";
  const turns = history
    .map((t, i) => `第 ${i + 1} 轮问：${t.question}\n第 ${i + 1} 轮答：${t.answer}`)
    .join("\n");
  return `${wrapUntrustedEvidence("此前对话（仅用于理解指代，不作为证据）", turns)}\n`;
}
