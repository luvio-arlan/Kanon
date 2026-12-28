// The score: Pachelbel's canon progression at 128 BPM, in C, built sample by sample.
//   node synth.mjs   → out/score.wav
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bass, bell, biquad, blip, bus, clap, convolve, db, glue, guitar, hallIR, hat, kick, limit, marimba, noiseGesture, piano, shaker, snap, snare, SR, strings, thock, tom, whistle, writeWav } from "./lib/dsp.mjs";
import { BEAT, CUES, DURATION } from "./src/score-map.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(OUT, { recursive: true });
const stems = {};
const stem = (name) => (stems[name] ??= bus(DURATION));
const SWING = 0.035;
const at = (beat) => { const q = Math.round(beat * 4); return (beat + (Math.abs(beat * 4 - q) < 0.01 && q % 2 ? SWING : 0)) * BEAT; };
const every = (from, to, step, fn) => { for (let b = from, i = 0; b < to - 1e-6; b += step, i++) fn(b, i); };

// ---- harmony: eight chords, two beats each, exactly as in the original
const CHORDS = [
  { root: 36, notes: [60, 64, 67, 71] }, { root: 35, notes: [59, 62, 67, 69] }, { root: 33, notes: [60, 64, 69, 71] }, { root: 31, notes: [59, 64, 67, 71] },
  { root: 29, notes: [60, 65, 69, 72] }, { root: 28, notes: [60, 64, 67, 72] }, { root: 29, notes: [60, 65, 69, 72] }, { root: 31, notes: [59, 62, 67, 74] },
];
const chord = (b) => CHORDS[Math.floor((b % 16) / 2)];
const inside = (b, ...spans) => spans.some(([x, y]) => b >= x && b < y);

const RIFF = [[0, 76], [0.75, 79], [1.5, 76], [2, 74], [2.75, 79], [3.5, 74], [4, 72], [4.75, 76], [5.5, 72], [6, 71], [6.75, 76], [7.5, 79], [8, 69], [8.75, 72], [9.5, 77], [10, 67], [10.75, 72], [11.5, 76], [12, 69], [12.75, 72], [13.5, 77], [14, 71], [14.75, 74], [15.25, 79], [15.75, 83]];
const TUNE = [[0, 1.4, 79], [1.5, 0.45, 76], [2, 0.9, 74], [3, 0.9, 79], [4, 1.4, 84], [5.5, 0.45, 83], [6, 0.9, 83], [7, 0.9, 79], [8, 1.4, 81], [9.5, 0.45, 79], [10, 0.9, 79], [11, 0.9, 76], [12, 0.7, 77], [12.75, 0.7, 81], [13.5, 0.45, 84], [14, 0.9, 83], [15, 0.8, 86]];

// ---- drums
const GROOVE = [[16, 28], [32, 64], [72, 88]];
every(8, 96, 1, (b) => {
  if (inside(b, ...GROOVE)) kick(stem("kick"), at(b));
  if (inside(b, [8, 14], [64, 68]) && b % 2 === 0) kick(stem("kick"), at(b), 0.85);
  if (inside(b, [28, 32])) kick(stem("kick"), at(b));
  if (b % 2 === 1 && inside(b, [8, 14], ...GROOVE, [64, 70])) clap(stem("clap"), at(b), 1, b % 4 === 1 ? -0.08 : 0.08);
});
every(16, 88, 4, (b) => { if (inside(b, ...GROOVE)) kick(stem("kick"), at(b + 2.75), 0.7); });
every(1, 16, 2, (b) => snap(stem("snap"), at(b), 1, 0.25));
every(64, 72, 1, (b) => snap(stem("snap"), at(b + 0.5), 0.7, b % 2 ? 0.4 : -0.4));
every(8, 88, 0.5, (b, i) => { if (i % 2 && inside(b, [8, 14], ...GROOVE)) hat(stem("hat"), at(b), 0.9, inside(b, [8, 14], [32, 40]) ? 0.03 : 0.07); });
every(16, 88, 0.25, (b, i) => { if (inside(b, ...GROOVE)) shaker(stem("shaker"), at(b), [1, 0.45, 0.75, 0.5][i % 4], -0.3); });
for (const [from, to] of [[14, 16], [70, 72]]) every(from, to, 0.25, (b) => snare(stem("snare"), at(b), 0.25 + (0.75 * (b - from)) / (to - from)));
[[28, 0], [28.75, 0], [29, 0], [29.5, 1], [30, 2], [30.5, 3], [31, 4], [31.25, 4], [31.5, 5], [31.75, 5]].forEach(([b, n]) => tom(stem("tom"), at(b), 45 + n * 3, 1, -0.5 + n * 0.2));
every(88, 92, 0.5, (b, i) => { kick(stem("kick"), at(b), i % 2 ? 0.8 : 1); clap(stem("clap"), at(b), 0.75, i % 2 ? 0.3 : -0.3); hat(stem("hat"), at(b + 0.25), 0.8, 0.03); });
const HITS = [92, 92.75, 93.5, 94, 94.5, 95];
HITS.forEach((b) => { kick(stem("kick"), at(b)); clap(stem("clap"), at(b)); });
[8, 16, 32, 48, 72, 80, 96].forEach((b) => hat(stem("crash"), at(b), 1, 0.42, 0.1));

// ---- bass: syncopated, with octave pops
every(8, 92, 2, (b) => {
  if (inside(b, [28, 32], [64, 72])) return;
  const { root } = chord(b);
  const low = root + (root < 31 ? 12 : 0);
  [[0, 0.6, 0, 1], [0.75, 0.3, 12, 0.7], [1.25, 0.2, 0, 0.75], [1.5, 0.4, 7, 0.85]].forEach(([d, len, up, v]) => bass(stem("bass"), at(b + d), len * BEAT, low + up, v));
});
every(64, 72, 2, (b) => bass(stem("bass"), at(b), 1.6 * BEAT, chord(b).root + 12, 0.7));
HITS.forEach((b) => bass(stem("bass"), at(b), 0.3 * BEAT, chord(b).root + 12, 1));
bass(stem("bass"), at(96), 2.4, 36, 1);

// ---- piano: bright stabs in a 3-3-2 pattern
const stab = (b, len, vel, up = 0) => chord(b).notes.forEach((m, i) => piano(stem("piano"), at(b) + i * 0.004, len * BEAT, m + up, vel, { bright: 2.1, release: 0.07 }));
[4, 5, 6, 7].forEach((b, i) => { CHORDS[[0, 1, 2, 7][i]].notes.forEach((m) => piano(stem("piano"), at(b), 0.5 * BEAT, m + 12, 0.8, { bright: 2.2, release: 0.09 })); kick(stem("kick"), at(b), 0.9); });
every(16, 92, 2, (b) => {
  if (inside(b, [28, 32], [32, 40], [64, 72])) return;
  [0, 0.75, 1.5].forEach((d, i) => stab(b + d, i === 0 ? 0.55 : 0.35, i === 0 ? 0.82 : 0.68, 12));
});
every(64, 72, 1, (b) => stab(b, 0.9, 0.55, 0));
[28, ...HITS].forEach((b) => stab(b, 0.35, 0.95, 12));
[48, 52, 55, 60, 64, 67, 72, 76].forEach((m, i) => piano(stem("piano"), at(96) + i * 0.006, 4.6, m, 0.85, { bright: 1.8, release: 0.5 }));

// ---- guitar: muted off-beat chops, a ringing strum on phrase starts
every(8, 88, 0.5, (b, i) => {
  if (inside(b, [28, 32], [64, 72])) return;
  const chop = i % 2 === 1;
  if (!chop && b % 8 !== 0) return;
  chord(b).notes.slice(0, 3).forEach((m, k) => guitar(stem("guitar"), at(b) + k * 0.007, m + 12, chop ? 0.8 : 1, chop ? 0.75 : 0.15, 0.45));
});
every(16.25, 88, 1, (b) => { if (inside(b, ...GROOVE)) guitar(stem("guitar"), at(b + 0.5), chord(b).notes[1] + 12, 0.35, 1, 0.5); });
[60, 64, 67, 72, 76, 79].forEach((m, i) => { guitar(stem("guitar"), at(96) + i * 0.02, m, 1, 0, 0.35); guitar(stem("guitar"), at(105.5) + i * 0.028, m, 0.7, 0, -0.2); });

// ---- marimba: the riff everything bounces to
every(8, 92, 16, (start) => RIFF.forEach(([d, m]) => {
  const b = Math.floor(start / 16) * 16 + d;
  for (const t of [b, b + 16]) if (t >= start && t < Math.min(92, start + 16) && !inside(t, [28, 32])) { marimba(stem("marimba"), at(t), m, d % 2 === 0 ? 1 : 0.8, -0.25); if (inside(t, [40, 48], [72, 88])) marimba(stem("marimba"), at(t), m + 12, 0.35, 0.3); }
}));

// ---- whistle and strings lift the choruses
for (const start of [16, 48, 72]) {
  const shift = start === 72 ? 8 : 0;
  const line = [...TUNE, ...TUNE.map(([d, l, m]) => [d + 16, l, m])].filter(([d]) => d >= shift && start - shift + d < { 16: 28, 48: 64, 72: 88 }[start]);
  whistle(stem("whistle"), line.map(([d, l, m]) => ({ t: at(start - shift + d), dur: l * BEAT, midi: m, vel: 1 })), 0.05);
}
const pad = (from, to, gain, voice, o) => { const list = []; every(from, to, 2, (b) => list.push({ t0: at(b), t1: at(b + 2), midi: chord(b).notes[voice] + 12 })); strings(stem("strings"), list, gain, o); };
[0, 1, 2, 3].forEach((v) => {
  const o = { attack: 0.09, release: 0.5, bright: 4, seed: 11 + v, pan: -0.45 + v * 0.3 };
  pad(48, 64, () => 0.8, v, o);
  pad(64, 72, (t) => 0.5 + 0.5 * Math.max(0, (t / BEAT - 66) / 6), v, o);
  pad(72, 92, () => 1, v, o);
  strings(stem("strings"), [{ t0: at(96), t1: at(106), midi: [60, 64, 67, 72][v] + 12 }], (t) => Math.max(0, 1 - (t / BEAT - 96) / 10) * 0.9, o);
});

// ---- the interface plays along: every press, pop and bounce in the picture
const FIVE = [72, 74, 76, 79, 84];
const fx = stem("fx");
const tuned = stem("chime");
for (const [b, kind, v] of CUES) {
  const t = b * BEAT;
  const pan = (v - 2) * 0.22;
  if (kind === "press") { thock(fx, t, 1, pan); marimba(tuned, t, FIVE[v] + 12, 0.9, pan); }
  if (kind === "bounce") { thock(fx, t, 0.4, pan); marimba(tuned, t, FIVE[v] + 12, 0.75, pan); }
  if (kind === "pop") blip(fx, t, 340 + v * 70, 900 + v * 160, 0.11, 0.55, pan);
  if (kind === "switch") { thock(fx, t, 0.8, 0.2); blip(fx, t + 0.02, 700 + v * 120, 1100 + v * 180, 0.07, 0.4, 0.2); }
  if (kind === "land") { thock(fx, t, 1.3); tom(fx, t, 33, 0.7); }
  if (kind === "flip" || kind === "swipe") noiseGesture(fx, t - 0.03, kind === "flip" ? 0.16 : 0.32, { amp: 0.5, freq: (u) => 1400 + 3800 * u, q: 1.4, pan });
  if (kind === "snap") { thock(fx, t, 1, pan); marimba(tuned, t, FIVE[v], 0.8, pan); }
  if (kind === "ripple") [0, 1, 2, 3, 4].forEach((i) => marimba(tuned, t + i * 0.035, FIVE[i] + 12, 0.28, -0.6 + i * 0.3));
  if (kind === "chime") [84, 88, 91].forEach((m, i) => bell(tuned, t + i * 0.055, m, 2.4, { decay: 0.6, pan: i * 0.2 }));
  if (kind === "sparkle") [84, 86, 88, 91, 93, 96, 98, 100].forEach((m, i) => bell(tuned, t + i * 0.045, m, 2, { decay: 0.5, pan: -0.6 + i * 0.17 }));
}
[72, 76, 79, 84, 88].forEach((m, i) => marimba(tuned, at(104) + i * 0.12 * BEAT + 0.1, m + 12, 0.6, (i - 2) * 0.2));
const RISE = [[14, 2], [30.5, 1.5], [70, 2], [90, 2]];
for (const [b, len] of RISE) noiseGesture(stem("rise"), at(b), len * BEAT, { env: (u) => u ** 2.2, amp: 1, freq: (u) => 700 + 7000 * u * u, q: 0.9 });
[8, 10, 12, 14, 20, 22, 24, 28, 36, 44, 51, 60, 68, 76, 80, 84].forEach((b, i) => noiseGesture(stem("rise"), at(b) - 0.16, 0.24, { env: (u) => (u < 0.66 ? (u / 0.66) ** 3 : (1 - (u - 0.66) / 0.34) ** 2), amp: 0.4, freq: (u) => 900 + 3600 * u, q: 1, pan: i % 2 ? 0.5 : -0.5 }));

// ---- mix: each stem is set by its own loudest passages, so balance does not depend on note counts
const level = ([L, R]) => {
  const n = Math.floor(0.1 * SR);
  const blocks = [];
  for (let i = 0; i + n < L.length; i += n) { let e = 0; for (let k = i; k < i + n; k++) e += L[k] * L[k] + R[k] * R[k]; blocks.push(e / n / 2); }
  blocks.sort((a, b) => b - a);
  const top = blocks.filter((e) => e > blocks[0] * 0.02).slice(0, 80);
  return Math.sqrt(top.reduce((s, e) => s + e, 0) / top.length);
};
// name: [target dB, reverb send, ducking under the kick, high-pass Hz]
const MIX = {
  kick: [-14, 0, 0, 30], bass: [-16.5, 0, 0.55, 38], clap: [-20.5, 0.16, 0, 300], snap: [-23, 0.22, 0, 500], snare: [-23, 0.12, 0, 160], tom: [-18, 0.12, 0, 60],
  hat: [-31, 0.03, 0, 5000], shaker: [-33, 0.03, 0.2, 3000], crash: [-29, 0.2, 0, 3500], piano: [-19.5, 0.12, 0.35, 170], guitar: [-23.5, 0.12, 0.25, 260],
  marimba: [-19.5, 0.16, 0.15, 200], whistle: [-21, 0.24, 0.1, 500], strings: [-25, 0.25, 0.45, 260], fx: [-23.5, 0.08, 0, 60], chime: [-23, 0.25, 0, 400], rise: [-29, 0.15, 0, 400],
};
const N = stem("kick")[0].length;
const duck = new Float32Array(N).fill(1);
const pump = (b) => { const s = Math.floor(b * BEAT * SR); for (let i = 0; i < 0.22 * SR && s + i < N; i++) duck[s + i] = Math.min(duck[s + i], 1 - Math.exp(-i / (0.07 * SR))); };
every(8, 92, 1, (b) => { if (inside(b, ...GROOVE, [88, 92]) || (inside(b, [8, 14]) && b % 2 === 0)) pump(b); });
const mix = [new Float32Array(N), new Float32Array(N)];
const send = [new Float32Array(N), new Float32Array(N)];
for (const [name, [target, wet, under, hp]] of Object.entries(MIX)) {
  const s = stem(name);
  for (const ch of s) biquad(ch, "hp", hp);
  if (name === "guitar") for (const ch of s) biquad(ch, "peak", 2600, 0.8, 3);
  if (name === "piano") for (const ch of s) { biquad(ch, "peak", 350, 0.9, -3); biquad(ch, "shelf", 5000, 0.7, 3); }
  const g = db(target) / level(s);
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { const v = s[c][i] * g * (1 - under * (1 - duck[i])); mix[c][i] += v; send[c][i] += v * wet; }
}
const room = hallIR(1.5, 21);
for (let c = 0; c < 2; c++) { biquad(send[c], "hp", 260); const wet = convolve(send[c], room[c]); for (let i = 0; i < N; i++) mix[c][i] += wet[i] * 1.5; }
for (const ch of mix) { biquad(ch, "peak", 3200, 0.7, 1); biquad(ch, "shelf", 9000, 0.7, 2); }
glue(mix[0], mix[1], -16, 1.8, 0.02, 0.16);
const drive = db(Number(process.env.DRIVE ?? 1.5));
for (const ch of mix) for (let i = 0; i < N; i++) { const fade = Math.min(1, (N - i) / (0.7 * SR)); ch[i] = Math.tanh(ch[i] * drive * 0.9) / 0.9 * fade; }
limit(mix[0], mix[1], -3.2);
writeWav(join(OUT, "score.wav"), mix[0], mix[1]);
