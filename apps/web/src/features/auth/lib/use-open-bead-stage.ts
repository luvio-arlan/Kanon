"use client";

import { type RefObject, useEffect, useState } from "react";
import { type BeadStage, openBeadStage } from "./bead-stage";

export interface BeadStageRefs {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  anchorRef: RefObject<HTMLElement | null>;
}

const quiet = () => document.querySelectorAll<HTMLElement>("[data-stage-quiet]");

export function useOpenBeadStage(refs: BeadStageRefs, options: { ready: boolean; still: boolean }) {
  const { canvasRef, anchorRef } = refs;
  const { ready, still } = options;
  const [stage, setStage] = useState<BeadStage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const anchor = anchorRef.current;
    if (!ready || !canvas || !anchor) return;
    const ctrl = new AbortController();
    let opened: BeadStage | null = null;
    openBeadStage({ canvas, anchor, quiet }, { still, signal: ctrl.signal })
      .then((next) => {
        opened = next;
        setStage(next);
      })
      .catch(() => setFailed(true));
    return () => {
      ctrl.abort();
      opened?.dispose();
    };
  }, [ready, still, canvasRef, anchorRef]);

  return { stage, failed };
}
