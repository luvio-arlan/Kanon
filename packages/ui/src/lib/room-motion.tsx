"use client";

import { addTransitionType, type ReactNode, startTransition, ViewTransition } from "react";
import { flushSync } from "react-dom";

export type RoomMotion = "room-reflow" | "room-dissolve" | "room-forward" | "room-back";

const ROOM_UPDATE = {
  "room-reflow": "room-reflow",
  "room-dissolve": "room-dissolve",
  "room-forward": "room-forward",
  "room-back": "room-back",
  default: "none",
} satisfies Record<RoomMotion | "default", string>;

const ROOM_PRESENCE = { "room-reflow": "room-reflow", default: "none" };

let reflowSequence = 0;

function reflowRoom(update: () => void) {
  if (
    typeof document === "undefined" ||
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return update();
  const root = document.documentElement;
  const sequence = ++reflowSequence;
  root.dataset.roomReflow = "";
  const release = () => {
    if (reflowSequence === sequence) delete root.dataset.roomReflow;
  };
  let applied = false;
  const commit = () => {
    if (applied) return;
    applied = true;
    flushSync(update);
  };
  try {
    const transition = document.startViewTransition(commit);
    void transition.ready.then(release, release);
    void transition.finished.catch(commit);
  } catch (error) {
    release();
    if (applied) throw error;
    commit();
  }
}

export function moveRoom(motion: RoomMotion, update: () => void): void {
  if (motion === "room-reflow") {
    reflowRoom(update);
    return;
  }
  startTransition(() => {
    addTransitionType(motion);
    update();
  });
}

export function RoomPart(p: {
  name: "sheet" | "sidebar" | "dock" | "ribbon";
  children: ReactNode;
}) {
  return (
    <ViewTransition
      name={`room-${p.name}`}
      default="none"
      share="room-dissolve"
      update={ROOM_UPDATE}
      enter={ROOM_PRESENCE}
      exit={ROOM_PRESENCE}
    >
      {p.children}
    </ViewTransition>
  );
}

export function SharedElement(p: { name: string; children: ReactNode }) {
  return (
    <ViewTransition name={p.name} default="none" share="room-flight">
      {p.children}
    </ViewTransition>
  );
}
