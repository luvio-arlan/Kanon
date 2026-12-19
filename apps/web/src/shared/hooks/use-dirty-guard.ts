"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { matchesCommand } from "@/shared/lib/shortcuts";

export function useDirtyGuard(params: {
  dirty: boolean;
  canSave: boolean;
  onSave: () => void | Promise<void>;
}) {
  const { dirty, canSave, onSave } = params;
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (!matchesCommand(event, "s") || event.defaultPrevented) return;
      if (event.isComposing) return;
      event.preventDefault();
      if (event.repeat) return;
      saveWithFeedback(dirty, canSave, saveRef.current);
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dirty, canSave]);
}
function saveWithFeedback(dirty: boolean, canSave: boolean, save: () => void | Promise<void>) {
  if (!dirty) toast("已是最新", { id: "canvas-save" });
  else if (!canSave)
    toast.error("当前步骤未通过校验，请检查必填项与数值范围", { id: "canvas-save" });
  else {
    void save();
  }
}
