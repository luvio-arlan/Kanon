"use client";

import type { ThesisDetail, ThesisRevision } from "@kanon/core";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { createDeferredThesisSync } from "../lib/thesis-sync-queue";
import { apiGetThesis } from "./canvas-api";

const SYNC_CHANNEL_NAME = "kanon-thesis-sync";
const TAB_SYNC_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`;
const DEFERRED_SYNC_MESSAGE =
  "另一个标签页已更新此研究档案。当前草稿保存后会自动同步；如提示冲突，请先比对再保存。";

let sharedChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  sharedChannel ??= new BroadcastChannel(SYNC_CHANNEL_NAME);
  return sharedChannel;
}

export function broadcastThesisSync({ id, updatedAt }: ThesisDetail) {
  getSyncChannel()?.postMessage({ senderId: TAB_SYNC_ID, id, updatedAt });
}

type ThesisSignal = { senderId?: string; id?: string; updatedAt?: string };

function shouldRefresh(data: ThesisSignal, thesisId: string, current: string) {
  return data?.id === thesisId && data.senderId !== TAB_SYNC_ID && isNewer(data.updatedAt, current);
}

function isNewer(candidate: string | undefined, current: string) {
  return Boolean(candidate) && Date.parse(candidate ?? "") > Date.parse(current);
}

export function useThesisBroadcastSync(
  { id: thesisId, updatedAt }: ThesisDetail,
  setThesis: React.Dispatch<React.SetStateAction<ThesisDetail>>,
  setRevisions: React.Dispatch<React.SetStateAction<ThesisRevision[]>>,
  hasPendingDraft?: () => boolean,
) {
  const updatedAtRef = useRef(updatedAt);
  updatedAtRef.current = updatedAt;

  useEffect(() => {
    const ch = getSyncChannel();
    if (!ch) return;
    const sync = createDeferredThesisSync({
      hasPendingDraft: () => hasPendingDraft?.() ?? false,
      onDeferred: () => toast.info(DEFERRED_SYNC_MESSAGE, { id: `thesis-sync-${thesisId}` }),
      refresh: async () => {
        const fresh = await apiGetThesis(thesisId);
        if (!fresh || !isNewer(fresh.thesis.updatedAt, updatedAtRef.current)) return;
        updatedAtRef.current = fresh.thesis.updatedAt;
        setThesis(fresh.thesis);
        if (fresh.revisions) setRevisions(fresh.revisions);
      },
    });
    const onMessage = ({ data }: MessageEvent<ThesisSignal>) => {
      if (shouldRefresh(data, thesisId, updatedAtRef.current)) sync.request();
    };
    ch.addEventListener("message", onMessage);
    return () => {
      sync.dispose();
      ch.removeEventListener("message", onMessage);
    };
  }, [thesisId, setThesis, setRevisions, hasPendingDraft]);
}
