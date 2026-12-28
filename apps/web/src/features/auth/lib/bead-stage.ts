import type { Swarm } from "@marketing/swarm.js";

type Rgb = readonly [number, number, number];

const INK: Rgb = [0.075, 0.082, 0.18];
const PEARL: Rgb = [0.9, 0.91, 0.98];
const ROOM = { light: [0.953, 0.957, 0.98], dark: [0.043, 0.047, 0.094] };
const LOGO_SIZE = 4.4;
const ACCENT_STROKE = 3;
const MEASURE_EVERY = 20;
const SLOW_FRAME_MS = 110;
const SLOW_FRAME_LIMIT = 18;
const STILL_INTERVAL_MS = 500;

export interface BeadStageTargets {
  canvas: HTMLCanvasElement;
  anchor: HTMLElement;
  quiet: () => Iterable<HTMLElement>;
}

export interface BeadStageView {
  dark: boolean;
  voice: number | null;
  scene: string;
}

export interface BeadStage {
  show(view: BeadStageView): void;
  dispose(): void;
}

function placeLogo(swarm: Swarm, tall: number, t: BeadStageTargets) {
  const room = t.canvas.getBoundingClientRect();
  const box = t.anchor.getBoundingClientRect();
  const unit = tall / Math.max(1, room.height);
  const toX = (px: number) => (px - room.left - room.width / 2) * unit;
  const toY = (px: number) => (room.top + room.height / 2 - px) * unit;
  Object.assign(swarm.pose, {
    x: toX(box.left + box.width / 2),
    y: toY(box.top + box.height / 2),
    scale: (Math.min(box.width, box.height) * unit) / LOGO_SIZE,
    yaw: -0.36,
    pitch: 0.08,
  });
  swarm.env.quiet = Array.from(t.quiet(), (el) => {
    const r = el.getBoundingClientRect();
    return [toX(r.left - 16), toY(r.bottom + 16), toX(r.right + 16), toY(r.top - 16)];
  });
}

function paintInk(swarm: Swarm, dark: boolean) {
  const { c, tag } = swarm.prepare("logo");
  const ink = dark ? PEARL : INK;
  for (let i = 0; i < tag.length; i++) {
    const stroke = tag[i] ?? 0;
    if (stroke > 0 && stroke !== ACCENT_STROKE) c.set(ink, i * 3);
  }
  swarm.pose.back = dark ? ROOM.dark : ROOM.light;
}

function trackPointer(swarm: Swarm, canvas: HTMLCanvasElement) {
  const aim = (event: PointerEvent) => {
    const room = canvas.getBoundingClientRect();
    swarm.pointer.x = (event.clientX - room.left) / Math.max(1, room.width);
    swarm.pointer.y = (event.clientY - room.top) / Math.max(1, room.height);
  };
  const isStage = (event: PointerEvent) =>
    event.target instanceof Element && !event.target.closest("[data-stage-quiet], a, button");
  const move = (event: PointerEvent) => {
    aim(event);
    swarm.pointer.on = isStage(event) ? 1 : 0;
  };
  const press = (event: PointerEvent) => {
    if (!isStage(event)) return;
    aim(event);
    swarm.strike(7, 1.9);
  };
  const leave = () => {
    swarm.pointer.on = 0;
  };
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", press, { passive: true });
  document.addEventListener("pointerleave", leave);
  return () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerdown", press);
    document.removeEventListener("pointerleave", leave);
  };
}

function runFrames(swarm: Swarm, calm: { matches: boolean }, measure: () => void) {
  let handle = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  let slow = 0;
  let count = 0;
  const next = () => {
    if (!calm.matches) handle = requestAnimationFrame(step);
    else timer = setTimeout(() => step(performance.now()), STILL_INTERVAL_MS);
  };
  const step = (now: number) => {
    if (calm.matches || count % MEASURE_EVERY === 0) measure();
    count += 1;
    if (last && now - last > SLOW_FRAME_MS && now - last < 2000) slow += 1;
    if (slow > SLOW_FRAME_LIMIT) calm.matches = true;
    last = now;
    swarm.frame(now);
    next();
  };
  next();
  return () => {
    cancelAnimationFrame(handle);
    clearTimeout(timer);
  };
}

function burstLogo(swarm: Swarm, { canvas, anchor }: BeadStageTargets) {
  const { x, y } = swarm.pointer;
  const room = canvas.getBoundingClientRect();
  const box = anchor.getBoundingClientRect();
  swarm.pointer.x = (box.left + box.width / 2 - room.left) / Math.max(1, room.width);
  swarm.pointer.y = (box.top + box.height / 2 - room.top) / Math.max(1, room.height);
  swarm.strike(5, 2.6);
  Object.assign(swarm.pointer, { x, y });
}

export async function openBeadStage(
  targets: BeadStageTargets,
  options: { still: boolean; signal: AbortSignal },
): Promise<BeadStage | null> {
  const { createSwarm, TALL } = await import("@marketing/swarm.js");
  if (options.signal.aborted) return null;
  const calm = { matches: options.still };
  const swarm = createSwarm(targets.canvas, { calm });
  if (!swarm) throw new Error("WebGL2 unavailable");
  const measure = () => placeLogo(swarm, TALL, targets);
  let shown: BeadStageView | null = null;
  measure();
  const releasePointer = trackPointer(swarm, targets.canvas);
  const stopFrames = runFrames(swarm, calm, measure);
  window.addEventListener("resize", measure);
  return {
    show: (view) => {
      if (shown?.dark !== view.dark) paintInk(swarm, view.dark);
      if (shown && shown.scene !== view.scene && !calm.matches) burstLogo(swarm, targets);
      swarm.env.solo = view.voice === null ? undefined : { voice: view.voice - 1, level: 0.82 };
      shown = view;
    },
    dispose: () => {
      stopFrames();
      releasePointer();
      window.removeEventListener("resize", measure);
    },
  };
}
