// The director: everything on screen at time t, as plain data.
import { clamp, ease, mix, rad, ramp, track, wobble } from "./math.js";
import { CUE, PLUCKS } from "./score-map.js";

export const VOICE = [[1.0, 0.33, 0.14], [1.0, 0.63, 0.16], [0.26, 0.42, 1.0], [0.1, 0.84, 0.64], [0.76, 0.34, 0.92]];
const V = CUE.voices;
const STORM = 0, POINT = 1, STRUNG = 2, FAN = 3, SOURCES = 4, MARK = 5, RAILS = 6, DUST = 7;
const RATIO = 1.6;

const FORMS = [
  [0, STORM, 0], [CUE.cut, POINT, 0], [CUE.stretch - 0.2, STRUNG, 2.6], [V[3] - 0.7, FAN, 2.0], [V[4] - 0.8, STRUNG, 1.7],
  [CUE.agent - 0.2, SOURCES, 1.9], [CUE.tutti - 0.35, RAILS, 1.1], [CUE.score - 0.5, STRUNG, 1.6], [CUE.release, STRUNG, 0], [CUE.mark - 1.9, MARK, 4.2],
];

function formation(t) {
  let i = FORMS.length - 1;
  while (i > 0 && t < FORMS[i][0]) i--;
  const [at, form, dur] = FORMS[i];
  if (i === 0 || dur === 0) return { a: form, b: form, mix: 1 };
  return { a: FORMS[i - 1][1], b: form, mix: clamp((t - at) / dur) };
}

function modes(t) {
  const out = new Array(20).fill(0);
  for (const [at, v, amp] of PLUCKS) {
    const dt = t - at;
    if (dt < 0 || dt > 9) continue;
    const attack = Math.min(1, dt / 0.035);
    for (let m = 0; m < 4; m++) {
      const shape = [0.5, 0.3, -0.16, 0.09][m];
      const decay = Math.exp(-dt * (0.62 + 0.5 * m));
      out[v * 4 + m] += amp * shape * decay * attack * Math.cos(2 * Math.PI * (2.55 + 0.13 * v) * (m + 1) * dt - 0.5 * Math.PI * (1 - attack));
    }
  }
  for (let v = 0; v < 5; v++) out[v * 4 + 1] += 0.035 * Math.sin(t * 0.6 + v * 1.7);
  return out;
}

const flash = (t, at, decay = 3.2) => (t < at ? 0 : Math.exp(-(t - at) * decay));

function lights(t) {
  const lit = V.map((at) => track(t, [[at - 0.05, 0], [at + 0.02, 1, "linear"], [at + 5.4, 0.85], [at + 7, 0.42]]));
  lit[0] = Math.max(lit[0], track(t, [[9.9, 0], [11, 0.8], [15, 0.8], [15.1, 0]]));
  const chorus = track(t, [[CUE.agent, 0], [CUE.agent + 1, 0.0], [CUE.tutti - 0.1, 0], [CUE.tutti, 1, "linear"], [CUE.release, 1], [CUE.release + 2.4, 0.12, "out"], [CUE.mark + 3, 0.2]]);
  return lit.map((value, v) => {
    const own = t < CUE.agent + 0.6 ? value : 0;
    const hit = PLUCKS.reduce((sum, [at, s, amp]) => (s === v ? sum + amp * flash(t, at, 2.6) : sum), 0);
    return (Math.max(own, chorus) + hit * 0.7) * (own > 0 || chorus > 0 ? 1 : 0);
  });
}

// Chapters look slightly below the sounding string, so it runs above the words.
const line = (t) => track(t, [[CUE.stretch, 0], [V[1] - 0.05, 0], [V[1] + 0.9, 1, "io"], [V[2] - 0.05, 1], [V[2] + 0.9, 2, "io"], [V[3], 2], [V[3] + 0.01, 4, "linear"]]);
const horizon = (t) => (2 - line(t)) * gap(t) - track(t, [[19.2, 0], [21.2, 2.0, "io"]]);

const facing = (yaw, pitch = 0, roll = 0) => ({ yaw: rad(yaw), pitch: rad(pitch), roll: rad(roll) });

// A product plane entering from the deep, settling, then leaving with the cut.
function settle(t, from, to, p) {
  if (t < from || t > to) return null;
  const inn = ease.out(ramp(from, from + (p.enter ?? 1.5), t));
  const drift = ramp(from, to, t);
  const out = ease.in(ramp(to - (p.leave ?? 0.4), to, t));
  return {
    tex: p.tex,
    at: [mix(p.start?.[0] ?? p.at[0] * 1.3, p.at[0], inn) + (p.pan?.[0] ?? 0) * drift, mix(p.start?.[1] ?? p.at[1] - 1.2, p.at[1], inn) + (p.pan?.[1] ?? 0) * drift, mix(p.start?.[2] ?? p.at[2] - 7, p.at[2], inn) + (p.pan?.[2] ?? 0) * drift + out * (p.exit ?? 0)],
    size: [p.width, p.width / (p.ratio ?? RATIO)],
    crop: p.crop ?? [0, 0, 1, 1],
    yaw: rad(mix(p.yaw[0], p.yaw[1], ease.sine(drift)) + (1 - inn) * (p.swing ?? 0)),
    pitch: rad(mix(p.pitch?.[0] ?? 0, p.pitch?.[1] ?? 0, ease.sine(drift))),
    roll: rad(p.roll ?? 0),
    alpha: ease.sine(ramp(from, from + 0.7, t)) * (1 - out),
    tint: p.tint,
    glow: p.glow ?? 1,
    exposure: p.exposure ?? 0.78,
    sheen: -1.2 + 2.6 * ease.io(ramp(from + 0.3, from + 2.6, t)),
  };
}

function planes(t) {
  const list = [];
  const add = (from, to, p) => { const s = settle(t, from, to, p); if (s) list.push(s); };
  add(20, V[1], { tex: "step-1", width: 6.5, at: [2.05, 0.05, 0.4], start: [4.6, -2.2, -9], yaw: [-24, -9], pitch: [5, 1], swing: -34, tint: VOICE[0], enter: 2.6, pan: [0, 0, 0.5] });
  add(V[1], V[2], { tex: "step-2", width: 6.5, at: [-2.05, 0.05, 0.4], yaw: [24, 9], pitch: [-4, 1], swing: 26, tint: VOICE[1], pan: [0, 0, 0.5] });
  add(V[2], V[3], { tex: "step-3", width: 10.4, at: [3.0, -0.6, 0.3], start: [5.6, -2.2, -4], yaw: [-34, -26], pitch: [16, 9], roll: -3, swing: -14, tint: VOICE[2], pan: [-0.5, 0.75, 0.7] });
  add(V[3] + 0.9, V[4], { tex: "valuation-dark", width: 6.3, at: [-2.15, 0.0, 0.6], start: [-3.8, 0.4, -9], yaw: [22, 8], pitch: [3, 0], swing: 22, tint: VOICE[3], exposure: 1.15, pan: [0, 0, 0.5] });
  add(V[4] + 0.35, CUE.agent, { tex: "ledger", width: 5.6, at: [3.4, 0.55, -2.6], start: [6.6, 1.2, -9], yaw: [-30, -20], tint: VOICE[4], glow: 0.6, exposure: 0.62 });
  add(V[4], CUE.agent, { tex: "step-5", width: 6.3, at: [1.95, -0.15, 0.4], yaw: [-22, -9], pitch: [4, 1], swing: -24, tint: VOICE[4], pan: [0, 0, 0.5] });
  add(CUE.audit, CUE.approve, { tex: "agent-dock", width: 7.3, at: [2.35, -0.05, 0.4], start: [3.2, -1.6, -6], yaw: [-20, -13], pitch: [6, 3], swing: -16, tint: VOICE[0], enter: 1.1, pan: [-0.1, 0, 0.5] });
  add(CUE.approve, CUE.mcp, { tex: "agent-full", width: 7.0, at: [-2.1, 0.0, 0.6], yaw: [22, 9], pitch: [-3, 1], swing: 22, tint: VOICE[3], enter: 1.1, pan: [0, 0, 0.45] });
  add(CUE.mcp, CUE.tutti, { tex: "mcp", width: 5.2, ratio: 1.43, crop: [0.222, 0.189, 0.556, 0.622], at: [2.1, 0.0, 0.8], yaw: [-22, -8], pitch: [4, 1], swing: -22, tint: VOICE[2], enter: 1.1, pan: [0, 0, 0.45] });
  if (t < V[3] || (t >= V[4] && t < CUE.agent)) for (const p of list) p.at[1] += horizon(t);
  corridor(t, list);
  add(CUE.score - 0.35, CUE.release, { tex: "home-dark", width: 8.4, at: [0, -0.62, 0.6], start: [0, -0.4, -26], yaw: [0, 0], pitch: [-9, -3], tint: VOICE[2], exposure: 1.2, enter: 2.2, leave: 0.02, glow: 1.3, pan: [0, -0.06, 0.2] });
  return list;
}

const GALLERY = ["step-1", "step-2", "step-3", "step-4", "step-5", "agent-dock", "matrix", "ledger", "home-light", "agent-full", "valuation-dark", "home-dark"];
function corridor(t, list) {
  if (t < CUE.tutti - 0.02 || t > CUE.score + 0.2) return;
  GALLERY.forEach((tex, i) => {
    const side = i % 2 ? 1 : -1;
    const dark = tex.endsWith("dark");
    list.push({
      tex, at: [side * 3.75, 0.55 * Math.sin(i * 2.2), -1 - i * 3.9], size: [5, 5 / RATIO], crop: [0, 0, 1, 1], ...facing(-side * 58, 0, side * 1.5),
      alpha: ramp(CUE.tutti, CUE.tutti + 0.15, t) * (1 - ramp(CUE.score - 0.3, CUE.score + 0.1, t)),
      tint: VOICE[i % 5], glow: 1, exposure: dark ? 1.25 : 0.74, sheen: -1 + 0.8 * (t - CUE.tutti) - i * 0.18,
    });
  });
}

function camera(t) {
  const c = { eye: [0, 0, 10], target: [0, 0, 0], fov: 35, roll: 0, shake: 0.05, focus: 10, aperture: 0.5 };
  if (t < CUE.cut) {
    const push = ease.in(ramp(0, CUE.cut, t));
    return { ...c, eye: [0.4 * Math.sin(t * 0.5), 0.2, 11 - 8.5 * push], fov: 38 + 22 * push, roll: 0.05 * Math.sin(t * 0.4) + 0.26 * push, shake: 0.06 + 0.22 * push, focus: 9 - 4 * push, aperture: 1.5 };
  }
  if (t < V[3] || (t >= V[4] && t < CUE.agent)) {
    const y = horizon(t);
    const z = track(t, [[CUE.cut, 6.5], [CUE.stretch, 5.6], [V[0], 8.6, "io"], [20, 9.6], [V[1], 9.1], [V[1] + 0.01, 10.4], [V[2], 9.4], [V[2] + 0.01, 9.4], [V[3], 8.4], [V[4], 10.8], [CUE.agent, 9.5]]);
    const x = track(t, [[CUE.cut, 0], [V[0], 0], [19.5, -0.5], [V[1], 0.5], [V[1] + 0.01, 0.6], [V[2], -0.4], [V[2] + 0.01, -0.6], [V[3], 0.5], [V[4], -0.6], [CUE.agent, 0.4]]);
    return { ...c, eye: [x, y + 0.25 * Math.sin(t * 0.3), z], target: [0, y, 0], focus: z - 0.2, aperture: t > V[2] && t < V[3] ? 1.5 : 0.8, shake: 0.045 };
  }
  if (t < V[4]) {
    const u = ramp(V[3], V[4], t);
    return { ...c, eye: [mix(-3.4, 1.0, ease.sine(u)), mix(1.8, 0.35, ease.sine(u)), mix(10.8, 9.4, u)], target: [0.2, 0.1, -0.4], focus: 9.3, aperture: 0.9, roll: mix(-0.06, 0.01, u) };
  }
  if (t < CUE.tutti) return { ...c, eye: [0.5 * Math.sin((t - CUE.agent) * 0.35), 0.25, track(t, [[CUE.agent, 13], [CUE.audit, 10.4, "out"], [CUE.tutti, 9.4]])], target: [0, track(t, [[CUE.audit - 0.3, -0.75], [CUE.audit + 0.6, 0, "io"]]), 0], focus: 9.4, aperture: 0.9 };
  if (t < CUE.score) {
    const u = ramp(CUE.tutti, CUE.score, t);
    return { ...c, eye: [0.45 * Math.sin(u * 7), 0.2 + 0.3 * Math.sin(u * 5), mix(8, -39, 0.35 * u + 0.65 * u * u)], target: [0.2 * Math.sin(u * 7 + 1), 0, mix(-2, -60, u)], fov: 58, roll: 0.09 * Math.sin(u * 6.3), focus: 5.5, aperture: 1.0, shake: 0.09 };
  }
  if (t < CUE.release) return { ...c, eye: [track(t, [[CUE.score, 0], [CUE.release, 0.45]]), track(t, [[CUE.score, 0.9], [CUE.release, 0.1]]), track(t, [[CUE.score, 14], [CUE.score + 2, 10.4, "out"], [CUE.release, 9.5]])], target: [0, 0.1, 0], focus: 9.2, aperture: 0.7 };
  return { ...c, eye: [0, 0, track(t, [[CUE.release, 9.5], [CUE.mark, 10.2], [CUE.end, 9.1, "sine"]])], focus: 9.6, aperture: 0.6, shake: 0.02 };
}

const gap = (t) => track(t, [[CUE.release - 6, 0.78], [CUE.release, 0.78], [CUE.release + 2, 0.5]]);

// Where words sit on a busy picture, the picture steps back.
function well(t) {
  if (t < CUE.cut) return { at: [0.5, 0.52, 0.34, 0.13], depth: Math.max(...[[1.4, 4.8], [5.1, 9]].map(([a, b]) => ease.sine(ramp(a, a + 0.7, t)) * (1 - ramp(b - 0.4, b, t) * (b < 9 ? 1 : 0)))) * 0.86 };
  if (t > V[3] && t < V[4]) return { at: [0.78, 0.38, 0.2, 0.26], depth: 0.9 * ease.sine(ramp(V[3], V[3] + 0.6, t)) };
  if (t > CUE.audit && t < CUE.tutti) return { at: [t > CUE.approve && t < CUE.mcp ? 0.79 : 0.16, 0.47, 0.2, 0.24], depth: 0.7 };
  return { at: [0.5, 0.5, 1, 1], depth: 0 };
}

export function direct(t) {
  const cam = camera(t);
  const shake = cam.shake;
  cam.eye = cam.eye.map((v, i) => v + wobble(t * 0.8, i + 1) * shake);
  cam.target = cam.target.map((v, i) => v + wobble(t * 0.7, i + 7) * shake * 0.6);
  const lit = lights(t);
  const tint = V.reduce((c, at, i) => (t >= at && t < CUE.agent ? VOICE[i] : c), [0.3, 0.36, 0.9]);
  const hits = [...V, CUE.agent, CUE.tutti, CUE.score].reduce((s, at) => s + flash(t, at, 4.5), 0);
  const inMark = t >= CUE.mark - 1.9;
  return {
    cam, lit, tint, gap: gap(t), modes: modes(t), form: formation(t), planes: planes(t),
    chaos: t < CUE.cut ? 0.35 + 0.65 * ease.in(ramp(0, CUE.cut, t)) : 0.2,
    glyphs: t < CUE.cut ? 0.5 * ease.sine(ramp(0.2, 2.4, t)) + 1.2 * ease.in(ramp(3, CUE.cut, t)) : 0,
    particles: t < CUE.cut ? 1.25 * ease.sine(ramp(0, 1.6, t)) : t < 9.9 ? 0 : track(t, [[9.9, 0], [10.05, 0.5, "linear"], [CUE.stretch, 0.32], [V[0], 1.1], [CUE.agent, 1.0], [CUE.release, 1], [CUE.release + 0.02, 0.55, "linear"], [CUE.mark, 1], [88, 1], [89.6, 0]]),
    point: t < CUE.stretch + 0.6 && t >= CUE.cut,
    strings: t < CUE.stretch ? 0 : track(t, [[CUE.stretch, 0], [CUE.stretch + 1.4, 0.75], [V[0], 1], [V[3] - 0.4, 1], [V[3] + 0.2, 0], [V[4] - 0.3, 0], [V[4], 1], [CUE.agent - 0.05, 1], [CUE.agent + 0.4, 0], [CUE.score - 0.05, 0], [CUE.score, 1.1, "linear"], [CUE.release, 1.1], [CUE.mark - 0.6, 0.12], [CUE.mark + 1, 0]]),
    reach: track(t, [[CUE.stretch, 0.002], [V[0] - 0.8, 1, "io"]]),
    spark: inMark ? 1.4 : 1,
    exposure: (t >= CUE.cut && t < 9.9 ? 0 : 1) * track(t, [[0, 0], [1, 1], [88.4, 1], [89.7, 0]]) * (1 + hits * 0.32),
    bloom: 0.085 + 0.05 * hits,
    aberration: 0.012 + 0.03 * hits + (t < CUE.cut ? 0.05 * ramp(4, 9, t) : 0),
    markAt: [0, 1.16, 0],
    well: well(t),
  };
}
