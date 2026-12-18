"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isDraftEqual, readStoredDraft } from "../lib/draft-storage";

function offerOlderDraft(storageKey: string, restore: () => void) {
  toast.warning("远端版本已更新，仍有未同步的旧草稿。", {
    id: `older-draft:${storageKey}`,
    action: { label: "用旧草稿覆盖", onClick: restore },
  });
}

function announceRestoredDraft(storageKey: string) {
  toast("已恢复上次未保存的草稿", { id: `restored-draft:${storageKey}` });
}

export function useDraftState<T>(
  options: { serverValue: T; serverVersion: string; validateStored?: (v: unknown) => v is T },
  storageKey: string,
  enabled: boolean,
) {
  const { serverValue, serverVersion, validateStored } = options;
  const [draft, setDraftRaw] = useState<T>(serverValue);
  const track = useRef({
    version: serverVersion,
    server: serverValue,
    hydratedKey: null as string | null,
    userEdited: false,
  });
  const setDraft = useCallback<React.Dispatch<React.SetStateAction<T>>>((next) => {
    track.current.userEdited = true;
    setDraftRaw(next);
  }, []);
  useEffect(() => {
    const state = track.current;
    if (!enabled || !validateStored || state.hydratedKey === storageKey || state.userEdited) return;
    state.hydratedKey = storageKey;
    const saved = readStoredDraft(storageKey, validateStored);
    if (!saved || isDraftEqual(saved.value, serverValue)) return;
    if (saved.baseVersion === serverVersion) {
      setDraftRaw(saved.value);
      announceRestoredDraft(storageKey);
      return;
    }
    offerOlderDraft(storageKey, () => {
      const stillPristine =
        !state.userEdited && state.version === serverVersion && state.hydratedKey === storageKey;
      if (stillPristine) setDraft(saved.value);
    });
  }, [enabled, validateStored, storageKey, serverVersion, serverValue, setDraft]);
  return { draft, setDraft, setDraftRaw, track };
}
