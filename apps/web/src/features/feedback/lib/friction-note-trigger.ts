import type { FeedbackContext } from "@kanon/core";

const FRICTION_NOTE_EVENT = "kanon:friction-note";

/** Global shortcut: ⌘⇧E / Ctrl+Shift+E (free of ⌘K palette, ⌘J agent, ⌘S save). */
export const FRICTION_NOTE_SHORTCUT = "⌘⇧E";

const BUILD_ID = process.env.NEXT_PUBLIC_KANON_BUILD_ID || "local";

export function isFrictionNoteShortcut(event: KeyboardEvent): boolean {
  return (
    (event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey && event.code === "KeyE"
  );
}

export function openFrictionNote(): void {
  window.dispatchEvent(new Event(FRICTION_NOTE_EVENT));
}

export function onFrictionNoteRequest(handler: () => void): () => void {
  window.addEventListener(FRICTION_NOTE_EVENT, handler);
  return () => window.removeEventListener(FRICTION_NOTE_EVENT, handler);
}

function readStep(search: string, onCanvas: boolean): number | null {
  const step = Number(new URLSearchParams(search).get("step"));
  if (Number.isInteger(step) && step >= 1 && step <= 5) return step;
  return onCanvas ? 1 : null;
}

/** Context attached to every note: route, thesis, canvas step, build and viewport. */
export function captureFrictionContext(): { route: string; context: FeedbackContext } {
  const { pathname, search } = window.location;
  const thesisSegment = /^\/thesis\/([^/]+)(\/[^/]+)?/.exec(pathname);
  const thesisId = thesisSegment?.[1] ? decodeURIComponent(thesisSegment[1]).slice(0, 64) : null;
  return {
    route: pathname.slice(0, 200) || "/",
    context: {
      thesisId,
      step: readStep(search, Boolean(thesisId) && !thesisSegment?.[2]),
      buildId: BUILD_ID.slice(0, 40),
      viewport: { width: window.innerWidth, height: window.innerHeight },
    },
  };
}
