"use client";

import { addTransitionType, type ReactNode, startTransition, ViewTransition } from "react";

export type RoomMotion = "room-reflow" | "room-dissolve" | "room-forward" | "room-back";

const ROOM_UPDATE = {
  "room-reflow": "room-reflow",
  "room-dissolve": "room-dissolve",
  "room-forward": "room-forward",
  "room-back": "room-back",
  default: "none",
} satisfies Record<RoomMotion | "default", string>;

const ROOM_PRESENCE = { "room-reflow": "room-reflow", default: "none" };

export function moveRoom(motion: RoomMotion, update: () => void): void {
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
