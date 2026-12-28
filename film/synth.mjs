// The score, synthesised from first principles: one eight-bar tune, five instruments, entering in
// canon six seconds apart while the picture lights one string per entry. 80 BPM, B minor → D major.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bell, biquad, boom, bus, convolve, db, glue, hallIR, limit, mtof, noiseGesture, piano, rng, SR, strings, sub, svfState, svfTick, tick, writeWav } from "./lib/dsp.mjs";
import { BEAT, CUE, DURATION } from "./src/score-map.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(OUT, { recursive: true });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const curve = (t, keys) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, x] = keys[i - 1]; const [b, y] = keys[i]; return x + ((y - x) * (t - a)) / (b - a); }
  return keys.at(-1)[1];
};

const dry = bus(DURATION + 1);
const wet = bus(DURATION + 1);
const noise = bus(DURATION + 1);
const both = (fn, send = 0.5) => { fn(dry, 1); fn(wet, send); };

// ------------------------------------------------------------------ plucked string (Karplus–Strong)
function pluck(out, t0, midi, vel, { decay = 0.996, bright = 0.5, pan = 0, gain = 1 } = {}) {
  const [L, R] = out;
  const start = Math.floor(t0 * SR);
  const period = SR / mtof(midi) - 0.5;
  const size = Math.floor(period);
  const frac = period - size;
  const line = new Float32Array(size + 1);
  const r = rng(start ^ (midi * 97));
  let lp = 0;
  for (let i = 0; i <= size; i++) { lp += (r() * 2 - 1 - lp) * (0.25 + 0.6 * bright); line[i] = lp; }
  const n = Math.min(L.length - start, Math.floor(5 * SR));
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * vel * gain * 0.42;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * vel * gain * 0.42;
  let head = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const a = line[head];
    const b = line[(head + 1) % (size + 1)];
    const v = a + (b - a) * frac;
    const y = decay * (0.5 * v + 0.5 * last);
    last = v;
    line[head] = y;
    head = (head + 1) % (size + 1);
    const env = Math.min(1, i / 60);
    L[start + i] += v * gl * env;
    R[start + i] += v * gr * env;
  }
}

// ------------------------------------------------------------------ big drum, clap of air
function drum(out, t0, vel, { freq = 58, drop = 60, decay = 0.42, pan = 0 } = {}) {
  const [L, R] = out;
  const start = Math.floor(t0 * SR);
  const r = rng(start ^ 0x9e3);
  let ph = 0;
  let lp = 0;
  for (let i = 0; i < 1.8 * SR && start + i < L.length; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (freq + drop * Math.exp(-t / 0.028))) / SR;
    lp += (r() * 2 - 1 - lp) * 0.22;
    const v = Math.tanh((Math.sin(ph) * Math.exp(-t / decay) + lp * Math.exp(-t / 0.035) * 0.9) * 1.7) * vel * 0.5;
    L[start + i] += v * (1 - Math.max(0, pan) * 0.5);
    R[start + i] += v * (1 + Math.min(0, pan) * 0.5);
  }
}

// ------------------------------------------------------------------ the canon
const BM = [47, [59, 62, 66]];
const G = [43, [59, 62, 67]];
const D = [50, [57, 62, 66]];
const A = [45, [57, 61, 64]];
const LOOP = [BM, G, D, A];
const CHORD = BEAT * 2;
const TUNE = [
  [[78, 2], [79, 2], [81, 2], [76, 2]],
  [[74, 1], [78, 1], [71, 1], [74, 1], [78, 1], [81, 1], [73, 1], [76, 1]],
  [71, 74, 78, 74, 67, 71, 74, 71, 69, 74, 78, 74, 69, 73, 76, 73].map((m) => [m, 0.5]),
  [[83, 1.5], [81, 0.5], [83, 1], [86, 1], [81, 1.5], [78, 0.5], [85, 1], [88, 1]],
];

function voiceNotes(enter, leave, order) {
  const notes = [];
  let t = enter;
  for (let p = 0; t < leave - 0.01; p++) {
    const phrase = TUNE[order[Math.min(p, order.length - 1)]];
    for (const [midi, beats] of phrase) {
      if (t >= leave - 0.01) break;
      notes.push({ t0: t, t1: Math.min(leave, t + beats * BEAT), midi, first: notes.length === 0 });
      t += beats * BEAT;
    }
  }
  return notes;
}

const calm = (t) => curve(t, [[CUE.agent - 0.01, 1], [CUE.agent, 0.45], [CUE.mcp, 0.5], [CUE.tutti - 0.01, 0.9], [CUE.tutti, 1]]);
const swell = (keys) => (t) => curve(t, keys);
const [v1, v2, v3, v4, v5] = CUE.voices;

for (const n of voiceNotes(v1, CUE.release, [0, 1, 2, 3, 2, 3, 0, 1, 2, 3])) {
  const vel = (n.first ? 0.9 : 0.66) * calm(n.t0);
  both((o, g) => { piano(o, n.t0, (n.t1 - n.t0) * 1.5, n.midi - 12, vel, { gain: 1.2 * g, bright: 0.9 }); if (n.midi % 12 !== 1) piano(o, n.t0, (n.t1 - n.t0) * 1.4, n.midi - 24, vel * 0.7, { gain: 0.8 * g, pan: -0.25 }); }, 0.55);
}
for (const n of voiceNotes(v2, CUE.release, [0, 1, 2, 3, 1, 2, 3, 2])) both((o, g) => pluck(o, n.t0, n.midi - 12, (n.first ? 0.95 : 0.62) * calm(n.t0) * g, { pan: 0.38, decay: 0.9975, bright: 0.6, gain: 1.15 }), 0.5);
{
  const notes = voiceNotes(v3, CUE.release, [0, 1, 2, 3, 0, 1, 3]).map((n) => ({ ...n, midi: n.midi - 24 }));
  both((o, g) => strings(o, notes, (t) => calm(t) * curve(t, [[v3, 0.7], [v4, 0.9], [CUE.agent, 0.9], [CUE.release, 1.25]]), { voices: 7, detune: 9, level: 0.17 * g, pan: -0.34, width: 0.4, attack: 0.09, release: 0.5, bright: 3.4, seed: 5 }), 0.7);
}
for (const n of voiceNotes(v4, CUE.release, [0, 1, 2, 3, 2, 3])) both((o, g) => bell(o, n.t0, n.midi, (n.first ? 0.6 : 0.36) * calm(n.t0) * g, { pan: 0.5, decay: 1.3 }), 0.9);
{
  const notes = voiceNotes(v5, CUE.release, [0, 1, 3, 0, 3]);
  both((o, g) => strings(o, notes, (t) => curve(t, [[v5, 0.6], [CUE.agent - 0.01, 0.9], [CUE.agent, 0.12], [CUE.tutti - 0.01, 0.4], [CUE.tutti, 1], [CUE.release, 1.3]]), { voices: 9, detune: 12, level: 0.17 * g, pan: 0.2, width: 0.9, attack: 0.12, release: 0.6, bright: 2.6, seed: 9 }), 0.8);
}

// ------------------------------------------------------------------ ground bass and harmony
const ground = [];
const inner = [[], [], []];
for (let t = v1; t < CUE.release - 0.01; t += CHORD) {
  const [root, triad] = LOOP[Math.round((t - v1) / CHORD) % 4];
  ground.push({ t0: t, t1: t + CHORD, midi: root - 12 });
  triad.forEach((midi, i) => inner[i].push({ t0: t, t1: t + CHORD, midi }));
}
sub(dry, ground, swell([[v1, 0.03], [v2 - 0.1, 0.07], [v2, 0.12], [v4, 0.16], [CUE.agent, 0.15], [CUE.tutti, 0.22], [CUE.release, 0.22]]));
both((o, g) => strings(o, ground.map((n) => ({ ...n, midi: n.midi + 12 })), swell([[v1, 0], [v2 - 3, 0.12], [v2, 0.5], [v4, 0.9], [CUE.agent, 0.5], [CUE.tutti - 0.01, 0.8], [CUE.tutti, 1.3], [CUE.release, 1.4]]), { voices: 6, detune: 8, level: 0.17 * g, attack: 0.12, release: 0.6, width: 0.35, bright: 4, seed: 21 }), 0.5);
inner.forEach((notes, i) => both((o, g) => strings(o, notes, swell([[v1, 0], [18, 0.18], [v2, 0.32], [v3, 0.45], [CUE.agent - 0.01, 0.8], [CUE.agent, 0.4], [CUE.tutti - 0.01, 0.7], [CUE.tutti, 1], [CUE.release, 1.15]]), { voices: 7, detune: 14, level: 0.1 * g, attack: 0.5, release: 1.2, pan: (i - 1) * 0.55, width: 0.6, bright: 2.2, seed: 40 + i }), 1));

// ------------------------------------------------------------------ pulse and drums
const grid = (from, to, step, fn) => { let i = 0; for (let t = from; t < to - 0.001; t += step) fn(t, i++); };
grid(v3, v4, CHORD * 2, (t) => both((o, g) => drum(o, t, 0.5 * g), 0.6));
grid(v4, CUE.agent, CHORD, (t, i) => { both((o, g) => { drum(o, t, 0.62 * g); if (i % 2) drum(o, t + BEAT * 1.5, 0.36 * g, { freq: 78, decay: 0.25, pan: 0.4 }); }, 0.6); });
grid(v5, CUE.agent, BEAT / 4, (t, i) => tick(dry, t, 5200 + (i % 4) * 700, (i % 4 === 0 ? 0.05 : 0.022) * clamp((t - v5) / 2, 0.3), i % 2 ? 0.5 : -0.5));
grid(CUE.agent, CUE.tutti, BEAT / 2, (t, i) => {
  const [root, triad] = LOOP[Math.floor((t - v1) / CHORD + 1e-6) % 4];
  const midi = [root, triad[0], triad[1], triad[2]][i % 4];
  both((o, g) => pluck(o, t, midi, 0.42 * g * (i % 4 === 0 ? 1 : 0.7), { pan: Math.sin(i * 0.8) * 0.7, bright: 0.25, decay: 0.99 }), 0.35);
});
grid(CUE.mcp, CUE.tutti, BEAT, (t, i) => both((o, g) => drum(o, t, (0.3 + 0.07 * i) * g), 0.5));
grid(CUE.mcp + 1.5, CUE.tutti, BEAT / 2, (t, i) => both((o, g) => drum(o, t, (0.22 + 0.05 * i) * g, { freq: 86, decay: 0.2, pan: i % 2 ? 0.6 : -0.6 }), 0.6));
grid(CUE.tutti + 3 - 3, CUE.release, CHORD, (t) => {
  both((o, g) => { drum(o, t, 0.85 * g, { freq: 50, decay: 0.55 }); drum(o, t + BEAT, 0.5 * g, { freq: 82, decay: 0.26, pan: 0.4 }); drum(o, t + BEAT * 1.5, 0.46 * g, { freq: 70, decay: 0.28, pan: -0.4 }); drum(o, t + BEAT * 1.75, 0.34 * g, { freq: 90, decay: 0.2, pan: 0.5 }); }, 0.6);
});
grid(CUE.tutti, CUE.release, BEAT / 4, (t, i) => tick(dry, t, 6100 + (i % 3) * 900, i % 4 === 0 ? 0.075 : 0.036, i % 2 ? 0.6 : -0.6));

// ------------------------------------------------------------------ impacts and risers
for (const [t, amp] of [[v1, 0.28], [v2, 0.36], [v3, 0.42], [v4, 0.5], [v5, 0.5], [CUE.agent, 0.62], [CUE.audit, 0.32], [CUE.approve, 0.32], [CUE.mcp, 0.36], [CUE.tutti, 0.85], [CUE.score, 0.9], [72, 0.6], [CUE.release, 0.95], [CUE.mark, 0.3]]) both((o, g) => boom(o, t, amp * g), 0.7);
const riser = (to, dur, amp) => both((o, g) => noiseGesture(o, to - dur, dur, { amp: amp * g, env: (u) => u ** 3 * (u > 0.985 ? (1 - u) / 0.015 : 1), freq: (u) => 300 + 7000 * u * u, q: 1.6 }), 0.8);
for (const [to, dur, amp] of [[v2, 2.2, 0.1], [v3, 1.8, 0.12], [v4, 1.8, 0.14], [v5, 1.8, 0.14], [CUE.agent, 2.6, 0.2], [CUE.tutti, 3, 0.34], [CUE.score, 2.6, 0.32], [CUE.release, 1.4, 0.2]]) riser(to, dur, amp);
for (const t of [CUE.tutti, CUE.score, 72]) both((o, g) => noiseGesture(o, t, 2.6, { amp: 0.12 * g, env: (u) => Math.exp(-u * 5), freq: (u) => 7500 - 3500 * u, q: 0.7 }), 0.9);

// ------------------------------------------------------------------ the market: a rising cluster of clicks
{
  const r = rng(2026);
  for (let t = 0.2; t < CUE.cut; t += (0.16 * (1 - t / 9.6) + 0.004) * (0.4 + 1.2 * r())) tick(noise, t, 900 + 7000 * r(), (0.012 + 0.05 * (t / 9) ** 2) * (0.4 + r()), r() * 2 - 1);
  [38, 45, 50, 51, 57, 58, 63, 64, 70, 71].forEach((midi, i) => {
    const notes = Array.from({ length: 36 }, (_, k) => ({ t0: k * 0.25, t1: (k + 1) * 0.25, midi: midi + (k / 36) ** 2 * (5 + (i % 4) * 3) }));
    strings(noise, notes, (t) => 0.05 + 1.5 * (t / 9) ** 2.6, { voices: 5, detune: 24, level: 0.085, pan: (i / 9) * 1.4 - 0.7, width: 0.5, attack: 0.3, release: 0.05, bright: 2.2 + i * 0.3, vib: 0.008, vibRate: 5.6 + i * 0.2, seed: 70 + i });
  });
  noiseGesture(noise, 1.5, 7.5, { amp: 0.34, env: (u) => u ** 3.4, freq: (u) => 180 + 6500 * u * u, q: 1.3 });
  for (const t of [0.6, 1.6, 3.4, 5.3, 6.4, 7.2, 7.8, 8.3, 8.65]) boom(noise, t, 0.22 + 0.035 * t);
}

// ------------------------------------------------------------------ silence, one note, and the last words
both((o, g) => piano(o, 10, 3.6, 62, 0.62, { gain: 1.25 * g }), 1.2);
both((o, g) => piano(o, 12, 3, 66, 0.5, { gain: 1.1 * g }), 1.2);
both((o, g) => piano(o, 13.5, 1.6, 69, 0.42, { gain: 1 * g }), 1.2);
for (const [t, midi, vel] of [[78, 50, 0.6], [78.75, 69, 0.42], [79.5, 74, 0.46], [80.4, 78, 0.55], [82.2, 81, 0.5], [83.25, 76, 0.36], [84, 74, 0.55], [84, 38, 0.6], [84, 57, 0.4]]) both((o, g) => piano(o, t, 5, midi, vel, { gain: 1.25 * g }), 1.1);
for (const [t, midi] of [[80.4, 90], [82.2, 93], [84, 86], [85.5, 98]]) both((o, g) => bell(o, t, midi, 0.2 * g, { decay: 2.2 }), 1.3);
[50, 57, 62, 66, 69, 76].forEach((midi, i) => both((o, g) => strings(o, [{ t0: 76.4, t1: 87.6, midi }], (t) => curve(t, [[76.4, 0], [80.4, 0.8], [84, 1], [87.4, 0]]), { voices: 7, detune: 12, level: 0.1 * g, attack: 0.9, release: 1.6, pan: (i / 5) * 1.2 - 0.6, width: 0.6, bright: 2.1, seed: 120 + i }), 1.1));
sub(dry, [{ t0: 78, t1: 88, midi: 38 }], (t) => curve(t, [[78, 0], [80.4, 0.1], [86, 0.08], [88, 0]]));

// ------------------------------------------------------------------ mix
const ir = hallIR(4.4, 11);
const out = [0, 1].map((c) => {
  biquad(wet[c], "hp", 170, 0.6);
  const hall = convolve(wet[c], ir[c]);
  const small = convolve(noise[c], ir[c].subarray(0, Math.floor(1.2 * SR)));
  const y = new Float32Array(Math.floor(DURATION * SR));
  for (let i = 0; i < y.length; i++) {
    const t = i / SR;
    const gate = t < CUE.cut ? 1 : 0;
    // the picture cuts to black: so does the room
    const room = t < CUE.release ? 1 : 1.25;
    y[i] = dry[c][i] + hall[i] * 0.3 * room + (noise[c][i] * 0.8 + small[i] * 0.14) * gate;
  }
  biquad(y, "hp", 26, 0.7);
  biquad(y, "hs", 150, 0.7, 9);
  biquad(y, "peak", 280, 0.8, -2.2);
  biquad(y, "peak", 2600, 0.7, 2.4);
  biquad(y, "hs", 7000, 0.7, 2.5);
  return y;
});
// the last bar before the title falls away instead of ringing at full weight
for (const y of out) for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] *= clamp(t / 0.4) * clamp((DURATION - t) / 1.6); }
glue(out[0], out[1], -17, 2.2, 0.02, 0.3);
let energy = 0;
let count = 0;
for (let i = CUE.tutti * SR; i < CUE.release * SR; i++) { energy += out[0][i] ** 2 + out[1][i] ** 2; count += 2; }
const gain = db(-14) / Math.sqrt(energy / count);
for (const y of out) for (let i = 0; i < y.length; i++) y[i] *= gain;
limit(out[0], out[1], -2);
writeWav(join(OUT, "score.wav"), out[0], out[1]);
process.stdout.write(`score.wav · ${DURATION}s · gain ${gain.toFixed(2)}\n`);
