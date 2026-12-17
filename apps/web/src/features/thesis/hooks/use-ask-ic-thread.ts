"use client";

import {
  type AgentAskResponse,
  ASK_HISTORY_ANSWER_MAX_LENGTH,
  ASK_HISTORY_MAX_TURNS,
  type AskTurn,
} from "@kanon/core";
import { useCallback, useRef, useState } from "react";
import { useOnUnmount } from "@/shared/hooks/use-on-unmount";
import { apiAskResearchIc } from "./canvas-api";

export interface AskIcThread {
  asking: boolean;
  answer: AgentAskResponse | null;
  error: string | null;
  thread: readonly AskTurn[];
  onAsk: (question: string) => Promise<boolean>;
  onCancel: () => void;
  onReset: () => void;
  prefill: string | null;
  onPrefill: (question: string) => void;
  onPrefillConsumed: () => void;
}

function toTurn(question: string, response: AgentAskResponse): AskTurn {
  return { question, answer: response.answer.slice(0, ASK_HISTORY_ANSWER_MAX_LENGTH) };
}

function usePrefill() {
  const [prefill, setPrefill] = useState<string | null>(null);
  const onPrefillConsumed = useCallback(() => setPrefill(null), []);
  return { prefill, onPrefill: setPrefill, onPrefillConsumed };
}

export function useAskIcThread(thesisId: string): AskIcThread {
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<AgentAskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thread, setThread] = useState<AskTurn[]>([]);
  const currentTurn = useRef<AskTurn | null>(null);
  const pending = useRef<AbortController | null>(null);
  useOnUnmount(() => pending.current?.abort());

  const onCancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    setAsking(false);
  }, []);
  const onReset = useCallback(() => {
    onCancel();
    currentTurn.current = null;
    setThread([]);
    setAnswer(null);
    setError(null);
  }, [onCancel]);
  const onAsk = useCallback(
    async (question: string) => {
      pending.current?.abort();
      const ctrl = new AbortController();
      pending.current = ctrl;
      const history = [...thread, ...(currentTurn.current ? [currentTurn.current] : [])].slice(
        -ASK_HISTORY_MAX_TURNS,
      );
      currentTurn.current = null;
      setThread(history);
      setAnswer(null);
      setError(null);
      setAsking(true);
      const res = await apiAskResearchIc(thesisId, question, history, ctrl.signal);
      if (ctrl.signal.aborted) return false;
      pending.current = null;
      setAsking(false);
      if (res.ok) currentTurn.current = toTurn(question, res.data);
      setAnswer(res.ok ? res.data : null);
      setError(res.ok ? null : res.error);
      return res.ok;
    },
    [thesisId, thread],
  );
  return { asking, answer, error, thread, onAsk, onCancel, onReset, ...usePrefill() };
}
