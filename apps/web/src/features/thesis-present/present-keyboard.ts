"use client";

import { useEffect } from "react";
import { ignoreKey, ignorePlainShortcut } from "@/shared/lib/shortcuts";

function resolvePresentKeyAction(
  key: string,
  count: number,
  p: { goPrev: () => void; goNext: () => void; goTo: (n: number) => void; onExit: () => void },
): (() => void) | null {
  if (key === "ArrowLeft" || key === "PageUp") return p.goPrev;
  if (key === "ArrowRight" || key === "PageDown" || key === " ") return p.goNext;
  if (key === "Home") return () => p.goTo(0);
  if (key === "End") return () => p.goTo(count - 1);
  if (key === "Escape") return p.onExit;
  const num = Number(key);
  return num >= 1 && num <= count ? () => p.goTo(num - 1) : null;
}

export function syncSlideQuery(index: number) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("slide", String(index + 1));
  window.history.replaceState(null, "", url.pathname + url.search);
}

export function usePresentKeyboard(p: {
  count: number;
  goPrev: () => void;
  goNext: () => void;
  goTo: (n: number) => void;
  onExit: () => void;
}) {
  const { count, goPrev, goNext, goTo, onExit } = p;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (ignorePresentationKey(event)) return;
      const action = resolvePresentKeyAction(event.key, count, { goPrev, goNext, goTo, onExit });
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [count, goNext, goPrev, goTo, onExit]);
}
function ignorePresentationKey(event: KeyboardEvent) {
  if (ignoreKey(event) || ignorePlainShortcut(event)) return true;
  return (
    event.key !== "Escape" &&
    event.target instanceof Element &&
    Boolean(event.target.closest("button,a,[role=button],[role=tab]"))
  );
}
