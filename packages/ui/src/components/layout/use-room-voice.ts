"use client";

import { type RefObject, useLayoutEffect } from "react";

const HOME_VOICE = 3;
let soundingVoice: number | null = null;

export function resolveRoomVoice(voice: number | undefined): number {
  return voice ?? HOME_VOICE;
}

export function useRoomVoice(
  roomRef: RefObject<HTMLElement | null>,
  voice: number,
  settled: boolean,
): void {
  useLayoutEffect(() => {
    const room = roomRef.current;
    const previous = soundingVoice;
    if (settled) soundingVoice = voice;
    if (!room || previous === null || previous === voice) return;
    room.dataset.voice = String(previous);
    if (!settled) return;
    void room.offsetWidth;
    room.dataset.voice = String(voice);
  }, [roomRef, voice, settled]);
}
