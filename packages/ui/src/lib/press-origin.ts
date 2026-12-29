"use client";

import { type CSSProperties, useRef } from "react";

let pressPoint: { x: number; y: number } | null = null;

if (typeof window !== "undefined") {
  window.addEventListener(
    "pointerdown",
    (event) => {
      pressPoint = { x: event.clientX, y: event.clientY };
    },
    { capture: true, passive: true },
  );
  window.addEventListener(
    "keydown",
    () => {
      pressPoint = null;
    },
    { capture: true, passive: true },
  );
}

export function usePressOrigin(open: boolean): CSSProperties | undefined {
  const origin = useRef<CSSProperties | undefined>(undefined);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current)
    origin.current = pressPoint
      ? ({ "--press-x": `${pressPoint.x}px`, "--press-y": `${pressPoint.y}px` } as CSSProperties)
      : undefined;
  wasOpen.current = open;
  return origin.current;
}
