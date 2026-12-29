"use client";

import { useEffect } from "react";

type ChunkLoader = () => Promise<unknown>;

function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback !== "function") {
    const timer = window.setTimeout(run, 600);
    return () => window.clearTimeout(timer);
  }
  const handle = window.requestIdleCallback(run, { timeout: 2500 });
  return () => window.cancelIdleCallback(handle);
}

export function useWarmChunks(loaders: readonly ChunkLoader[]): void {
  useEffect(
    () =>
      whenIdle(() => {
        for (const load of loaders) load().catch(() => undefined);
      }),
    [loaders],
  );
}
