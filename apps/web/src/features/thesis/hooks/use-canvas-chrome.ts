"use client";

import { getResearchStepMeta, type ThesisSummary } from "@kanon/core";
import { moveRoom } from "@kanon/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOnUnmount } from "@/shared/hooks/use-on-unmount";
import type { AutoSaveStatus } from "@/shared/hooks/use-thesis-step-draft";
import { readByokConfig } from "@/shared/lib/client-provider-storage";
import type { SaveFailure } from "@/shared/lib/network/save-failure";
import type { StepId } from "../components/canvas-chrome";
import { AGENT_DOCK_QUERY } from "./use-agent-surface";
import { useCanvasShortcuts } from "./use-canvas-shortcuts";

export type CanvasModalKey = "cmd" | "ai" | "del" | "agent";

function findAdjacentThesisId(
  allTheses: readonly ThesisSummary[],
  currentId: string,
  delta: -1 | 1,
): string | null {
  if (allTheses.length < 2) return null;
  const idx = allTheses.findIndex((item) => item.id === currentId);
  return allTheses[(idx + delta + allTheses.length) % allTheses.length]?.id ?? null;
}

function useSyncTracker() {
  const [syncStatus, setSyncStatus] = useState<AutoSaveStatus>("idle");
  const [syncFailure, setSyncFailure] = useState<SaveFailure | null>(null);
  const flushRef = useRef<(() => Promise<void>) | null>(null);
  const mountedRef = useRef(true);
  mountedRef.current = true;
  useOnUnmount(() => {
    mountedRef.current = false;
  });

  const setSyncState = useCallback(
    (status: AutoSaveStatus, flush: (() => Promise<void>) | null, failure?: SaveFailure | null) => {
      if (!mountedRef.current) return;
      setSyncStatus(status);
      setSyncFailure(status === "error" ? (failure ?? null) : null);
      flushRef.current = flush;
    },
    [],
  );

  const clearNonErrorSync = useCallback(() => {
    if (!mountedRef.current) return;
    setSyncStatus((prev) => (prev === "error" ? "error" : "idle"));
  }, []);

  const flushPending = useCallback(async () => {
    const fn = flushRef.current;
    if (!fn) return;
    await fn();
  }, []);

  const hasPendingDraft = useCallback(() => flushRef.current !== null, []);
  return useMemo(
    () => ({
      syncStatus,
      syncFailure,
      flushRef,
      setSyncState,
      clearNonErrorSync,
      flushPending,
      hasPendingDraft,
    }),
    [syncStatus, syncFailure, setSyncState, clearNonErrorSync, flushPending, hasPendingDraft],
  );
}

function syncCanvasStepUrl(currentId: string, step: StepId, thesis?: ThesisSummary) {
  if (typeof window === "undefined") return;
  if (thesis)
    document.title = `${thesis.ticker} · ${thesis.companyName} · ${getResearchStepMeta(step).title} — KANON 卡农`;
  window.history.replaceState(null, "", `/thesis/${currentId}?step=${step}`);
}

function useSeamlessNavigation(
  currentId: string,
  allTheses: readonly ThesisSummary[],
  initialStep: StepId,
) {
  const router = useRouter();
  const [nav, setNav] = useState<{ step: StepId }>({ step: initialStep });
  const sync = useSyncTracker();
  const jumpToStep = useCallback(
    (step: StepId) => {
      if (step === nav.step) return;
      if (sync.flushRef.current) {
        void sync.flushPending();
      } else {
        sync.clearNonErrorSync();
      }
      moveRoom(step > nav.step ? "room-forward" : "room-back", () => setNav({ step }));
      syncCanvasStepUrl(
        currentId,
        step,
        allTheses.find((t) => t.id === currentId),
      );
    },
    [currentId, nav.step, sync, allTheses],
  );

  const cycleThesis = useCallback(
    (delta: -1 | 1) => {
      const nextId = findAdjacentThesisId(allTheses, currentId, delta);
      if (!nextId) return;
      const href = nav.step > 1 ? `/thesis/${nextId}?step=${nav.step}` : `/thesis/${nextId}`;
      void sync.flushPending().finally(() => router.push(href));
    },
    [allTheses, currentId, nav.step, router, sync],
  );

  return {
    nav,
    syncStatus: sync.syncStatus,
    syncFailure: sync.syncFailure,
    setSyncState: sync.setSyncState,
    flushPending: sync.flushPending,
    hasPendingDraft: sync.hasPendingDraft,
    jumpToStep,
    cycleThesis,
  };
}

function moveAgent(update: () => void) {
  if (window.matchMedia(AGENT_DOCK_QUERY).matches) moveRoom("room-reflow", update);
  else update();
}

export function useCanvasChromeState(
  currentId: string,
  allTheses: readonly ThesisSummary[],
  initialStep: StepId = 1,
) {
  const [focusMode, setFocusMode] = useState(false);
  const [modals, setModals] = useState({ cmd: false, ai: false, del: false, agent: false });
  const [hasByok, setHasByok] = useState(false);
  const navCtrl = useSeamlessNavigation(currentId, allTheses, initialStep);

  useEffect(() => {
    setHasByok(Boolean(readByokConfig()));
  }, []);

  const toggleFocus = useCallback(() => moveRoom("room-reflow", () => setFocusMode((v) => !v)), []);
  const toggleAgent = useCallback(
    () => moveAgent(() => setModals((prev) => ({ ...prev, agent: !prev.agent }))),
    [],
  );
  const setModal = useCallback((key: CanvasModalKey, val: boolean) => {
    const apply = () => setModals((prev) => ({ ...prev, [key]: val }));
    if (key === "agent") moveAgent(apply);
    else apply();
  }, []);

  useCanvasShortcuts({
    disabled: modals.cmd || modals.ai || modals.del,
    onSelectStep: navCtrl.jumpToStep,
    onToggleFocus: toggleFocus,
    onToggleAgent: toggleAgent,
    onCycleThesis: navCtrl.cycleThesis,
  });

  return useMemo(
    () => ({
      ...navCtrl,
      focusMode,
      modals,
      hasByok,
      setHasByok,
      toggleFocus,
      setModal,
    }),
    [focusMode, hasByok, modals, navCtrl, setModal, toggleFocus],
  );
}
