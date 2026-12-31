"use client";

import { useCallback, useRef, useState } from "react";
import { useOnUnmount } from "@/shared/hooks/use-on-unmount";
import { type AskExchange, buildAskHistory, MIN_QUESTION_LENGTH } from "../lib/ask-history";
import { apiAskResearchIc } from "./canvas-api";

export interface AskIcThread {
  exchanges: readonly AskExchange[];
  asking: boolean;
  draft: string;
  focusToken: number;
  onDraftChange: (next: string) => void;
  onStage: (question: string) => void;
  onRestore?: () => void;
  onAsk: (question: string) => Promise<void>;
  onCancel: () => void;
  onReset: () => void;
}

function useAskDraft() {
  const [{ draft, backup }, change] = useState({ draft: "", backup: "", staged: false });
  const [focusToken, setFocusToken] = useState(0);
  const setDraft = useCallback((next: string) => {
    change((prev) => ({ ...prev, draft: next, staged: false }));
  }, []);
  const onStage = useCallback((question: string) => {
    change((prev) => {
      const save = !prev.staged && prev.draft.trim() && prev.draft !== question;
      return { backup: save ? prev.draft : prev.backup, draft: question, staged: true };
    });
    setFocusToken((n) => n + 1);
  }, []);
  const restore = useCallback(() => {
    change((prev) => ({
      draft: prev.backup,
      backup: prev.staged ? "" : prev.draft,
      staged: false,
    }));
    setFocusToken((n) => n + 1);
  }, []);
  return { draft, focusToken, setDraft, onStage, onRestore: backup ? restore : undefined };
}

function useExchangeLog() {
  const [exchanges, setExchanges] = useState<AskExchange[]>([]);
  const pending = useRef<{ id: number; ctrl: AbortController } | null>(null);
  const nextId = useRef(1);
  useOnUnmount(() => pending.current?.ctrl.abort());
  const settle = useCallback((id: number, patch: Partial<AskExchange>) => {
    pending.current = null;
    setExchanges((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);
  const open = useCallback((question: string) => {
    const active = { id: nextId.current++, ctrl: new AbortController() };
    pending.current = active;
    setExchanges((prev) => [
      ...prev.filter((e) => e.status !== "failed" || e.question !== question),
      { id: active.id, question, status: "asking", response: null, error: null },
    ]);
    return active;
  }, []);
  const onCancel = useCallback(() => {
    const active = pending.current;
    if (!active) return;
    active.ctrl.abort();
    settle(active.id, { status: "cancelled" });
  }, [settle]);
  const onReset = useCallback(() => {
    pending.current?.ctrl.abort();
    pending.current = null;
    setExchanges([]);
  }, []);
  return { exchanges, pending, open, settle, onCancel, onReset };
}

export function useAskIcThread(thesisId: string): AskIcThread {
  const { exchanges, pending, open, settle, onCancel, onReset } = useExchangeLog();
  const { draft, focusToken, setDraft, onStage, onRestore } = useAskDraft();
  const onAsk = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (question.length < MIN_QUESTION_LENGTH || pending.current) return;
      const { id, ctrl } = open(question);
      if (draft.trim() === question) setDraft("");
      const history = buildAskHistory(exchanges);
      const res = await apiAskResearchIc(thesisId, question, history, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (res.ok) settle(id, { status: "answered", response: res.data });
      else settle(id, { status: "failed", error: res.error });
    },
    [draft, exchanges, open, pending, setDraft, settle, thesisId],
  );
  return {
    exchanges,
    asking: exchanges.at(-1)?.status === "asking",
    draft,
    focusToken,
    onDraftChange: setDraft,
    onRestore,
    onStage,
    onAsk,
    onCancel,
    onReset,
  };
}
