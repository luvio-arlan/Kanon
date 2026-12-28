import { createEngine } from "./engine.js";
import { attach } from "./parts.js";
import { CUTS, load, scenes } from "./scenes.js";
import { BEAT, SHOTS } from "./score-map.js";
import { clipFrame } from "./web.js";

async function start() {
  const canvas = document.getElementById("stage");
  const [width, height] = (new URLSearchParams(location.search).get("size") ?? "1920x1080").split("x").map(Number);
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
  const engine = createEngine(canvas, width, height);
  attach(engine);
  const sample = "看懂研究KANON0123456789%";
  await Promise.all([500, 600, 700, 800, 900].flatMap((w) => [document.fonts.load(`${w} 100px "Geist"`, sample), document.fonts.load(`${w} 100px "Noto Sans SC"`, sample)]));
  await load();
  window.__seek = (t, { samples = 24, frame = 0, fps = 60 } = {}) => {
    const now = t / BEAT + 1e-6;
    const shot = SHOTS.findLast((s) => now >= s.at) ?? SHOTS[0];
    const low = CUTS.findLast((c) => now >= c), high = CUTS.find((c) => c > now) ?? 1e3;
    engine.render((dt) => scenes[shot.name](Math.min(high - 1e-4, Math.max(low, now + dt / BEAT)) - shot.at), { samples, seed: frame, shutter: 0.55 / fps });
  };
  window.__clip = (name, layout, b, { samples = 32, fps = 30, still = false } = {}) => engine.render((dt) => clipFrame(name, layout, still ? b : b + dt / BEAT), { samples, shutter: 0.5 / fps });
  return true;
}
window.__ready = start();
