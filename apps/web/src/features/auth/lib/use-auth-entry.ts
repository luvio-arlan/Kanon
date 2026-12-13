"use client";

import { AuthSessionResponseSchema } from "@kanon/core";
import { useEffect, useState } from "react";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export function useAuthEntry(initialInviteRequired: boolean) {
  const [inviteRequired, setInviteRequired] = useState(initialInviteRequired);
  const [nextPath, setNextPath] = useState<string | undefined>();
  const [inviteCode, setInviteCode] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(params.get("next") ?? undefined);
    setInviteCode(params.get("invite")?.trim().slice(0, 64) ?? "");
    const ctrl = new AbortController();
    void kanonFetch("/api/auth/me", AuthSessionResponseSchema, {
      signal: ctrl.signal,
      timeoutMs: 15000,
    }).then((res) => {
      if (!res.ok || ctrl.signal.aborted) return;
      if (res.data.user) window.location.replace("/");
      else setInviteRequired(res.data.inviteRequired);
    });
    return () => ctrl.abort();
  }, []);

  return { nextPath, inviteRequired, inviteCode, setInviteCode };
}
