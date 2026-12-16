"use client";

import type { RefObject } from "react";
import { useEffect, useRef } from "react";

export function useMobileDrawerA11y(p: {
  open: boolean;
  onClose: () => void;
  contentRef: RefObject<HTMLDivElement | null>;
  menuBtnRef: RefObject<HTMLButtonElement | null>;
  closeBtnRef: RefObject<HTMLButtonElement | null>;
}) {
  const { open, onClose, contentRef, menuBtnRef, closeBtnRef } = p;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (contentRef.current) contentRef.current.inert = open;
    if (open) {
      closeBtnRef.current?.focus();
    } else if (wasOpenRef.current) {
      menuBtnRef.current?.focus();
    }
    wasOpenRef.current = open;
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, contentRef, menuBtnRef, closeBtnRef]);
}
