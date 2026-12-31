import {
  type AgentAskResponse,
  ASK_HISTORY_ANSWER_MAX_LENGTH,
  ASK_HISTORY_MAX_TURNS,
  type AskTurn,
  hasLocalOnlyMarker,
} from "@kanon/core";

export interface AskExchange {
  id: number;
  question: string;
  status: "asking" | "answered" | "failed" | "cancelled";
  response: AgentAskResponse | null;
  error: string | null;
}

export const MIN_QUESTION_LENGTH = 4;

export function buildAskHistory(exchanges: readonly AskExchange[]): AskTurn[] {
  return exchanges
    .flatMap((e) =>
      e.response && !e.response.localOnly && !hasLocalOnlyMarker(e)
        ? [
            {
              question: e.question,
              answer: e.response.answer.slice(0, ASK_HISTORY_ANSWER_MAX_LENGTH),
            },
          ]
        : [],
    )
    .slice(-ASK_HISTORY_MAX_TURNS);
}
