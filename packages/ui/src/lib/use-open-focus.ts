"use client";

import { type RefObject, useEffect, useRef } from "react";

export function useOpenFocus<T extends HTMLElement>(active = true): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return ref;
}
