"use client";

import { AuthSessionResponseSchema } from "@kanon/core";
import { useEffect, useState } from "react";
import { resolveSafeRedirect } from "@/shared/lib/account/safe-redirect";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export function stripInviteParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("invite");
  return `${url.pathname}${url.search}${url.hash}`;
}

export function useAuthEntry(initialInviteRequired: boolean) {
  const [inviteRequired, setInviteRequired] = useState(initialInviteRequired);
  const [nextPath, setNextPath] = useState<string | undefined>();
  const [inviteCode, setInviteCode] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") ?? undefined;
    setNextPath(next);
    setInviteCode(params.get("invite")?.trim().slice(0, 64) ?? "");
    if (params.has("invite")) {
      window.history.replaceState(null, "", stripInviteParam(window.location.href));
    }
    const ctrl = new AbortController();
    void kanonFetch("/api/auth/me", AuthSessionResponseSchema, {
      signal: ctrl.signal,
      timeoutMs: 15000,
    }).then((res) => {
      if (!res.ok || ctrl.signal.aborted) return;
      if (res.data.user) window.location.replace(resolveSafeRedirect(next));
      else setInviteRequired(res.data.inviteRequired);
    });
    return () => ctrl.abort();
  }, []);

  return { nextPath, inviteRequired, inviteCode, setInviteCode };
}
