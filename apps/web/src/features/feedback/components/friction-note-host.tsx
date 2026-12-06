"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useHasOpened } from "@/shared/hooks/use-has-opened";
import { isFrictionNoteShortcut, onFrictionNoteRequest } from "../lib/friction-note-trigger";

const FrictionNoteDialog = dynamic(
  () => import("./friction-note-dialog").then((m) => m.FrictionNoteDialog),
  { ssr: false },
);

/** Mounted once per signed-in surface; opens on ⌘⇧E or the 「记一笔」 palette command. */
export function FrictionNoteHost() {
  const [open, setOpen] = useState(false);
  const mounted = useHasOpened(open);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isFrictionNoteShortcut(event)) return;
      event.preventDefault();
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    const offRequest = onFrictionNoteRequest(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      offRequest();
    };
  }, []);

  return mounted ? <FrictionNoteDialog open={open} onOpenChange={setOpen} /> : null;
}
