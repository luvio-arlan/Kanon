"use client";

import type { ThesisDetail, ThesisRevision } from "@kanon/core";
import { useEffect, useRef } from "react";
import { apiGetThesis } from "./canvas-api";

const SYNC_CHANNEL_NAME = "kanon-thesis-sync";
const TAB_SYNC_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`;

export function broadcastThesisSync({ id, updatedAt }: ThesisDetail) {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
    ch.postMessage({ senderId: TAB_SYNC_ID, id, updatedAt });
    ch.close();
  } catch (err) {
    void err;
  }
}

type ThesisSignal = { senderId?: string; id?: string; updatedAt?: string };

function shouldRefresh(data: ThesisSignal, thesisId: string, current: string) {
  return data?.id === thesisId && data.senderId !== TAB_SYNC_ID && isNewer(data.updatedAt, current);
}

function isNewer(candidate: string | undefined, current: string) {
  return candidate && Date.parse(candidate) > Date.parse(current);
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
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
    let active = true;
    ch.onmessage = async ({ data }: MessageEvent<ThesisSignal>) => {
      if (!shouldRefresh(data, thesisId, updatedAtRef.current)) return;
      const fresh = await apiGetThesis(thesisId);
      if (
        !active ||
        hasPendingDraft?.() ||
        !fresh ||
        !isNewer(fresh.thesis.updatedAt, updatedAtRef.current)
      )
        return;
      updatedAtRef.current = fresh.thesis.updatedAt;
      setThesis(fresh.thesis);
      if (fresh.revisions) setRevisions(fresh.revisions);
    };
    return () => {
      active = false;
      ch.close();
    };
  }, [thesisId, setThesis, setRevisions, hasPendingDraft]);
}
