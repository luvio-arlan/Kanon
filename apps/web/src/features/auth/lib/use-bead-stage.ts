"use client";

import { useTheme } from "@kanon/ui";
import { useReducedMotion } from "framer-motion";
import { useLayoutEffect } from "react";
import type { BeadStageView } from "./bead-stage";
import { type BeadStageRefs, useOpenBeadStage } from "./use-open-bead-stage";

export function useBeadStage({
  canvasRef,
  anchorRef,
  voice,
  scene,
}: BeadStageRefs & Omit<BeadStageView, "dark">) {
  const { theme, mounted } = useTheme();
  const still = useReducedMotion() ?? false;
  const dark = theme === "dark";
  const { stage, failed } = useOpenBeadStage({ canvasRef, anchorRef }, { ready: mounted, still });

  useLayoutEffect(() => stage?.show({ dark, voice, scene }), [stage, dark, voice, scene]);

  return { failed };
}
