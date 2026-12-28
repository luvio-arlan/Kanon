// Every shape is a set of targets for the same beads: position, colour, radius.
// `live` moves the targets each frame; `paint` recolours them.
export const INK = [0.075, 0.082, 0.18], PEARL = [0.97, 0.975, 1];
export const VOICES = [[1, 0.24, 0.12], [1, 0.66, 0], [0.09, 0.43, 1], [0.02, 0.73, 0.5], [0.55, 0.24, 1]];
const LOGO = ["M16.3 0H24.8L27.4 48.1L12 66.3L16.3 0Z", "M73.8 0H89.4C88.2 21.5 76.2 38.2 49.6 50C35.2 63.4 27.6 79.4 26.7 100H10.6C11.4 77.2 19.6 60.8 36 50C59.8 34.4 72.1 19.8 73.8 0Z", "M54.5 54.8C64.2 63.6 74.8 77.5 88.9 100H72.1C64.5 84.8 56.6 70.6 46.8 60.4L54.5 54.8Z"];

let seed = 7, grain = 1;
export const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const TAU = Math.PI * 2;

// Collects beads, shuffles them so that morphs swarm instead of streaming, and turns the rest into drifters.
export class Pile {
  constructor() { this.beads = []; }
  add(x, y, z, colour, radius, tag = 0, form = 1) { this.beads.push([x, y, z, colour, radius, tag, form]); }
  seal(n, { far = 1, live, paint, tint = VOICES, rigid = 0, hold = 420 } = {}) {
    const beads = this.beads;
    for (let i = beads.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [beads[i], beads[j]] = [beads[j], beads[i]]; }
    beads.length = Math.min(beads.length, n);
    const solid = beads.length;
    while (beads.length < n) {
      const angle = rand() * TAU, ring = (2.5 + rand() * 3.4) * far;
      beads.push([Math.cos(angle) * ring * 1.35, Math.sin(angle) * ring * 0.8, -1.9 - rand() * 1.6, tint[Math.floor(rand() * tint.length)], beads.length - solid < 110 ? 0.016 + rand() ** 4 * 0.1 : 0, -1, 1]);
    }
    const p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), tag = new Float32Array(n), form = new Float32Array(n);
    beads.forEach(([x, y, z, colour, radius, t, f], i) => { p.set([x, y, z], i * 3); c.set(colour, i * 3); s[i] = radius; tag[i] = t; form[i] = f; });
    return { p, c, s, tag, form, solid, live, paint, rigid, hold };
  }
}

// Hexagonal packing inside a mask, at the finest pitch that still fits the budget.
function pack(budget, width, height, layers, inside, place) {
  let low = 0.01, high = 0.4, cells = [];
  for (let step = 0; step < 14; step++) {
    const pitch = (low + high) / 2;
    cells = [];
    for (let k = 0; k < layers; k++) for (let row = 0, y = -height / 2; y <= height / 2; y += pitch * 0.866, row++) {
      for (let x = -width / 2 + (((row + k) % 2) * pitch) / 2; x <= width / 2; x += pitch) {
        const hit = inside(x, y);
        if (hit) cells.push([x, y, (k - (layers - 1) / 2) * pitch * 0.82, hit]);
      }
    }
    if (cells.length > budget) low = pitch; else high = pitch;
    cells.pitch = pitch;
  }
  const { pitch } = cells;
  for (const [x, y, z, hit] of cells) {
    const j = () => (rand() - 0.5) * pitch * 0.08;
    place(x + j(), y + j(), z + j(), hit, pitch * (0.53 + rand() * 0.05));
  }
}
const lit = (x, y, z) => 0.66 + 0.4 * Math.max(0, x * -0.42 + y * 0.78 + z * 0.46);

// Fills a flat drawing with evenly spaced beads that hug its outline, then inflates it like a balloon.
// A darker sheet in the middle keeps the room from showing through.
export function inflate(count, W, H, draw, puff, place) {
  const w = Math.round(W * 110), h = Math.round(H * 110), at = raster(w, h, draw), far = new Float32Array(w * h);
  let area = 0;
  for (let i = 0; i < far.length; i++) if (at(i % w, Math.floor(i / w))) { far[i] = 1e4; area++; }
  const near = (i, j, d) => { if (far[j] + d < far[i]) far[i] = far[j] + d; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; near(i, i - 1, 1); near(i, i - w, 1); near(i, i - w - 1, 1.414); near(i, i - w + 1, 1.414); }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; near(i, i + 1, 1); near(i, i + w, 1); near(i, i + w + 1, 1.414); near(i, i + w - 1, 1.414); }
  const depth = (x, y) => { const u = Math.min(w - 2, Math.max(1, x)), v = Math.min(h - 2, Math.max(1, y)), a = Math.floor(u), b = Math.floor(v), i = b * w + a, f = u - a, g = v - b; return (far[i] * (1 - f) + far[i + 1] * f) * (1 - g) + (far[i + w] * (1 - f) + far[i + w + 1] * f) * g; };
  const slope = (x, y) => { const e = 2.5, gx = depth(x + e, y) - depth(x - e, y), gy = depth(x, y + e) - depth(x, y - e), l = Math.hypot(gx, gy) || 1; return [gx / l, gy / l]; };
  // Three sheets everywhere, plus two more beads per spot along the steep rim: the finest pitch the budget allows.
  let pitch = Math.sqrt((3 * area) / (count * 0.866));
  for (let round = 0; round < 12; round++) { let rim = 0; for (let i = 0; i < far.length; i++) if (far[i] && far[i] < pitch * 1.9) rim++; pitch = Math.sqrt((3 * area + 2 * rim) / (count * 0.866)); }
  const points = [];
  for (let y = pitch / 2, row = 0; y < h; y += pitch * 0.866, row++) for (let x = (row % 2) * pitch * 0.5; x < w; x += pitch) if (depth(x, y) > pitch * 0.1) points.push([x, y]);
  const cell = pitch * 1.1, wide = Math.ceil(w / cell) + 1;
  for (let round = 0; round < 46; round++) {
    const grid = new Map();
    points.forEach(([x, y], i) => { const key = Math.floor(y / cell) * wide + Math.floor(x / cell); (grid.get(key) ?? grid.set(key, []).get(key)).push(i); });
    points.forEach((p, i) => {
      const key = Math.floor(p[1] / cell) * wide + Math.floor(p[0] / cell);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of grid.get(key + a * wide + b) ?? []) {
        if (j === i) continue;
        const dx = p[0] - points[j][0], dy = p[1] - points[j][1], d = Math.hypot(dx, dy) || 0.1;
        if (d < cell) { const f = ((cell - d) / d) * 0.16; p[0] += dx * f; p[1] += dy * f; }
      }
      const inside = depth(p[0], p[1]), edge = pitch * 0.42;
      if (inside < edge) { const [gx, gy] = slope(p[0], p[1]); p[0] += gx * (edge - inside); p[1] += gy * (edge - inside); }
    });
  }
  for (const [x, y] of points) {
    const hit = at(x, y);
    if (!hit) continue;
    const u = Math.min(1, depth(x, y) / (puff * 110)), up = Math.sqrt(1 - (1 - u) ** 2), [gx, gy] = slope(x, y), side = 1 - u;
    place((x / w - 0.5) * W, (0.5 - y / h) * H, 0, hit, (pitch / 110) * (0.6 + u * 0.35), 0.62);
    if (depth(x, y) < pitch * 1.9) {
      const first = depth(x, y) < pitch * 0.9, v = first ? u : Math.min(1, (depth(x, y) - pitch * 0.5) / (puff * 110)), high = Math.sqrt(1 - (1 - v) ** 2) * (first ? 0.5 : 1), off = first ? 0 : pitch * 0.5;
      for (const face of [1, -1]) place(((x - gx * off) / w - 0.5) * W, (0.5 - (y - gy * off) / h) * H, face * high * puff * 0.8, hit, (pitch / 110) * 0.63, lit(-gx * (1 - v), gy * (1 - v), face * high));
    }
    for (const face of [1, -1]) place((x / w - 0.5) * W, (0.5 - y / h) * H, face * up * puff * 0.8, hit, (pitch / 110) * 0.63, lit(-gx * side, gy * side, face * up));
  }
}
function raster(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  draw(g);
  const { data } = g.getImageData(0, 0, w, h);
  return (x, y) => { const i = (Math.round(y) * w + Math.round(x)) * 4; return data[i + 3] > 200 ? Math.round(data[i] / 40) + 1 : 0; };
}
export const drawK = (g) => { const s = g.canvas.width / 104; g.scale(s, s); g.translate(2, 2); LOGO.forEach((d, i) => { g.fillStyle = `rgb(${i * 40},0,0)`; g.fill(new Path2D(d)); }); };
function ball(pile, count, [cx, cy, cz], radius, colour, bead, tag) {
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    pile.add(cx + Math.cos(a) * r * radius, cy + y * radius, cz + Math.sin(a) * r * radius, typeof colour === "function" ? colour(Math.cos(a) * r, y, Math.sin(a) * r) : colour, bead * grain * (0.97 + rand() * 0.1), tag, lit(Math.cos(a) * r, y, Math.sin(a) * r));
  }
}

export function makeShapes(n) {
  const shapes = {}, build = {};

  // The logo. Every few beats a wave of colour runs through it, one voice after another.
  build.logo = () => {
    const pile = new Pile();
    inflate(n * 0.93, 4.4, 4.4, drawK, 0.36, (x, y, z, hit, r, f) => pile.add(x, y, z, hit === 3 ? VOICES[0] : INK, r, hit, f));
    shapes.logo = pile.seal(n, {
      paint(C, t, { p, c, tag }, env) {
        const cycle = 6.4, now = t % cycle;
        for (let i = 0; i < n; i++) {
          const o = i * 3; let r = c[o], g = c[o + 1], b = c[o + 2];
          if (tag[i] > 0) {
            const along = (p[o] * 0.55 - p[o + 1] + 3.3) / 6.6;
            for (let v = 0; v < 5; v++) {
              const d = along - (now * 0.42 - v * 0.17 - 0.1);
              const w = d < 0 ? Math.min(1, Math.exp(d * 4.4) * 1.9) * Math.min(1, -d * 34) : 0;
              r += (VOICES[v][0] - r) * w; g += (VOICES[v][1] - g) * w; b += (VOICES[v][2] - b) * w;
            }
          }
          if (env.solo && tag[i] > 0) { const [R, G, B] = VOICES[env.solo.voice], w = env.solo.level; r += (R - r) * w; g += (G - g) * w; b += (B - b) * w; }
          C[o] = r; C[o + 1] = g; C[o + 2] = b;
        }
      },
      live(T, t, { p, tag }) {
        const now = t % 6.4;
        for (let i = 0; i < n; i++) {
          const o = i * 3, along = (p[o] * 0.55 - p[o + 1] + 3.3) / 6.6;
          let lift = 0;
          if (tag[i] > 0) for (let v = 0; v < 5; v++) { const d = along - (now * 0.42 - v * 0.17 - 0.1); lift += Math.exp(-d * d * 260); }
          T[o] = p[o]; T[o + 1] = p[o + 1]; T[o + 2] = p[o + 2] + lift * 0.26;
        }
      },
    });
  };

  // Film: beads run around the screen, wherever the page has put it.
  build.frame = () => {
    const pile = new Pile();
    for (let i = 0; i < n; i++) pile.add(rand(), (rand() + rand() - 1) * 0.5, (rand() - 0.5) * 0.5, VOICES[Math.floor(rand() * 5)], 0.013 + rand() ** 3 * 0.06, Math.floor(rand() * 5));
    shapes.frame = pile.seal(n, {
      live(T, t, { p, tag }, env) {
        const { x, y, w, h } = env.screen, round = 2 * (w + h);
        for (let i = 0; i < n; i++) {
          const o = i * 3, off = 0.13 + Math.abs(p[o + 1]) * 0.62 + Math.sin(t * 1.3 + p[o] * 25 + tag[i]) * 0.03;
          let d = ((p[o] + t * (0.016 + tag[i] * 0.005)) % 1) * round, px, py;
          if (d < w) { px = d - w / 2; py = h / 2 + off; } else if ((d -= w) < h) { px = w / 2 + off; py = h / 2 - d; } else if ((d -= h) < w) { px = w / 2 - d; py = -h / 2 - off; } else { px = -w / 2 - off; py = (d - w) - h / 2; }
          T[o] = x + px; T[o + 1] = y + py; T[o + 2] = p[o + 2];
        }
      },
    });
  };

  // 1 — a core with its moat.
  build.moat = () => {
    const pile = new Pile();
    ball(pile, Math.floor(n * 0.3), [0, 0, 0], 0.92, (x, y) => mix(VOICES[0], [1, 0.5, 0.3], Math.max(0, y) * 0.8), 0.042, 1);
    for (let i = 0; i < n * 0.6; i++) {
      const ring = i % 3, a = rand() * TAU, tube = Math.sqrt(rand()) * [0.17, 0.12, 0.07][ring], b = rand() * TAU, R = [1.42, 1.94, 2.36][ring] + Math.cos(b) * tube;
      pile.add(Math.cos(a) * R, Math.sin(b) * tube, Math.sin(a) * R, ring === 1 ? PEARL : ring ? VOICES[1] : rand() < 0.16 ? PEARL : VOICES[0], (0.022 + rand() * 0.022) * grain, 2 + ring);
    }
    shapes.moat = pile.seal(n, {
      tint: [VOICES[0], PEARL],
      live(T, t, { p, tag }) {
        const breathe = 1 + Math.sin(t * 2.4) * 0.025;
        for (let i = 0; i < n; i++) {
          const o = i * 3, k = tag[i], x = p[o], y = p[o + 1], z = p[o + 2];
          if (k < 2) { const f = k === 1 ? breathe : 1; T[o] = x * f; T[o + 1] = y * f; T[o + 2] = z * f; continue; }
          const a = t * [0.55, -0.4, 0.28][k - 2], c = Math.cos(a), s = Math.sin(a);
          T[o] = x * c - z * s; T[o + 2] = x * s + z * c; T[o + 1] = y + Math.sin(Math.atan2(T[o + 2], T[o]) * 3 + t * 1.6 + k) * 0.06;
        }
      },
    });
  };

  // 2 — a field that rises and falls against the line you drew in advance.
  build.field = () => {
    const pile = new Pile(), cols = Math.round(Math.sqrt(n * 0.86 * 2.1)), rows = Math.floor((n * 0.86) / cols);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) pile.add(((i + (j % 2) * 0.5) / (cols - 0.5) - 0.5) * 7.6, 0, (j / (rows - 1) - 0.5) * 3.5, VOICES[1], 0.032 * grain, 1);
    for (let i = 0; i < n * 0.05; i++) pile.add((i / (n * 0.05) - 0.5) * 7.6, -0.2, 2.06, INK, 0.03 * grain, 2);
    shapes.field = pile.seal(n, {
      rigid: 1, hold: 150,
      tint: [VOICES[1], PEARL],
      live(T, t, { p, tag }) {
        for (let i = 0; i < n; i++) {
          const o = i * 3, x = p[o], z = p[o + 2];
          T[o] = x; T[o + 2] = z;
          // The front edge stays above the line, so the two never cross.
          T[o + 1] = tag[i] === 1 ? (Math.sin(x * 1.1 + t * 0.9) * 0.32 + Math.sin(z * 1.9 - t * 1.2 + x * 0.6) * 0.24 + Math.sin(x * 2.7 - t * 0.7) * 0.1) * (0.25 + 0.75 * Math.min(1, (1.75 - z) / 1.1)) : p[o + 1];
        }
      },
      paint(C, t, { c, tag }, env) {
        for (let i = 0; i < n; i++) {
          const o = i * 3, under = tag[i] === 1 ? Math.min(1, Math.max(0, (-0.2 - env.T[o + 1]) * 7)) : 0, crest = tag[i] === 1 ? Math.max(0, env.T[o + 1]) * 0.9 : 0;
          for (let k = 0; k < 3; k++) { const base = c[o + k] + (PEARL[k] - c[o + k]) * crest; C[o + k] = base + (VOICES[0][k] - base) * under; }
        }
      },
    });
  };

  // 3 — a filing, read line by line; the line you need steps forward.
  build.page = () => {
    const pile = new Pile(), W = 2.9, H = 3.9, lines = 8;
    const text = (x, y) => { const row = ((H / 2 - 0.42 - y) / (H - 0.7)) * lines, i = Math.floor(row), end = [0.5, 1, 0.92, 0.66, 1, 0.96, 0.7, 0.88][i]; return i >= 0 && i < lines && row - i > 0.3 && row - i < (i ? 0.72 : 0.9) && x > -W / 2 + 0.3 && x < -W / 2 + 0.3 + (W - 0.6) * end ? i + 1 : 0; };
    pack(n * 0.68, W, H, 1, (x, y) => text(x, y) + 1, (x, y, z, hit, r) => { const row = hit - 1; pile.add(x, y, 0, PEARL, r * 1.08, 0); if (row) pile.add(x, y, 0.09, row === 5 ? VOICES[1] : row === 1 ? INK : VOICES[2], r * 1.08, row); });
    shapes.page = pile.seal(n, {
      rigid: 1, hold: 150,
      tint: [VOICES[2], PEARL],
      live(T, t, { p, tag }) {
        const scan = ((t * 0.32) % 1.5) * lines;
        for (let i = 0; i < n; i++) {
          const o = i * 3, k = tag[i], near = k > 0 ? Math.exp(-((scan - k) ** 2) * 1.6) : 0, x = p[o], y = p[o + 1];
          T[o] = x + (k === 5 ? 0.16 : 0); T[o + 1] = y;
          T[o + 2] = p[o + 2] + near * 0.2 + (k === 5 ? 0.62 + Math.sin(t * 1.7 + x) * 0.05 : 0) + (k < 0 ? 0 : Math.sin(x * 1.2 + y * 0.7 + t * 0.9) * 0.09);
        }
      },
    });
  };

  // 4 — three scenarios, three columns. Heights follow the sliders.
  build.bars = () => {
    const pile = new Pile(), shade = [[0.5, 0.94, 0.78], VOICES[3], [0, 0.42, 0.31]], side = 0.46, across = Math.round(Math.sqrt(n / 46)), up = Math.floor((n * 0.9) / 3 / (4 * across) - across / 5);
    for (let b = 0; b < 3; b++) {
      const at = (b - 1) * 1.5, q = (i) => (i / across) * 2 - 1;
      for (let f = 0; f < 4; f++) for (let i = 0; i < across; i++) for (let j = 0; j <= up; j++) { const e = q(i); pile.add(at + [e, 1, -e, -1][f] * side, j / up, [1, -e, -1, e][f] * side, shade[b], 0.041 * grain, b + 1, [0.92, 0.7, 0.7, 1.02][f]); }
      for (let i = 1; i < across; i++) for (let j = 1; j < across; j++) pile.add(at + q(i) * side, 1, q(j) * side, shade[b], 0.041 * grain, b + 1, 1.12);
    }
    shapes.bars = pile.seal(n, {
      rigid: 1,
      tint: [VOICES[3], PEARL],
      live(T, t, { p, tag }, env) {
        const h = [0.55, 1, 1.62].map((f, b) => Math.min(4.5, Math.max(0.16, env.value * f)) * (1 + Math.sin(t * 1.8 - b * 0.8) * 0.018));
        for (let i = 0; i < n; i++) { const o = i * 3, k = tag[i]; T[o] = p[o]; T[o + 2] = p[o + 2]; T[o + 1] = k > 0 ? p[o + 1] * h[k - 1] - 1.9 : p[o + 1]; }
      },
    });
  };

  // 5 — a metronome: the rule keeps time whatever the market does.
  build.metronome = () => {
    const pile = new Pile(), pitch = Math.sqrt(27 / (n * 0.74));
    for (let y = -1.75; y <= 1.75; y += pitch * 0.9) {
      const v = (1.75 - y) / 3.5, half = 0.4 + v * 0.9, deep = half * 0.72;
      for (let f = 0; f < 4; f++) {
        const long = f % 2 ? deep : half, steps = Math.round((2 * long) / pitch);
        for (let i = 0; i < steps; i++) { const e = (i / steps) * 2 - 1; pile.add([e, 1, -e, -1][f] * half, y, [1, -e, -1, e][f] * deep, f === 0 && Math.abs(e * half) < 0.09 && y < 1.3 && y > -1.2 ? PEARL : mix([0.7, 0.47, 1], VOICES[4], v), pitch * 0.56, 1, [1, 0.72, 0.7, 0.94][f]); }
      }
    }
    for (let x = -0.38; x <= 0.38; x += pitch) for (let z = -0.27; z <= 0.27; z += pitch) pile.add(x, 1.75, z, [0.7, 0.47, 1], pitch * 0.56, 1);
    for (let y = 0; y < 3.15; y += 0.032) if (Math.abs(y - 2.3) > 0.27) for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + y * 20; pile.add(Math.cos(a) * 0.03, y, Math.sin(a) * 0.03 + 1.08, INK, 0.027, 2); }
    ball(pile, Math.floor(n * 0.07), [0, 2.3, 1.08], 0.3, VOICES[1], 0.032, 2);
    shapes.metronome = pile.seal(n, {
      rigid: 2,
      tint: [VOICES[4], VOICES[1], PEARL],
      live(T, t, { p, tag }, env) {
        const a = (env.swing ?? Math.sin(t * Math.PI * 1.06)) * 0.42, c = Math.cos(a), s = Math.sin(a);
        for (let i = 0; i < n; i++) {
          const o = i * 3;
          if (tag[i] === 2) { T[o] = p[o] * c + p[o + 1] * s; T[o + 1] = p[o + 1] * c - p[o] * s - 1.35; T[o + 2] = p[o + 2]; } else { T[o] = p[o]; T[o + 1] = p[o + 1]; T[o + 2] = p[o + 2]; }
        }
      },
    });
  };

  // Agent — one living sphere that carries all five voices.
  build.orb = () => {
    const pile = new Pile();
    ball(pile, Math.floor(n * 0.92), [0, 0, 0], 1.62, (x, y, z) => { const h = ((Math.atan2(y + z * 0.4, x) / TAU + 1.5) % 1) * 5, i = Math.floor(h); return mix(VOICES[i % 5], VOICES[(i + 1) % 5], (h - i) ** 2); }, 0.043, 1);
    shapes.orb = pile.seal(n, {
      live(T, t, { p, tag }, env) {
        const swell = 1 + env.pulse * 0.35;
        for (let i = 0; i < n; i++) {
          const o = i * 3, x = p[o], y = p[o + 1], z = p[o + 2];
          const f = tag[i] === 1 ? swell * (1 + Math.sin(x * 2.3 + t * 1.5) * Math.sin(y * 2.6 - t * 1.1) * Math.sin(z * 2.2 + t * 0.9) * 0.13) : 1;
          T[o] = x * f; T[o + 1] = y * f; T[o + 2] = z * f;
        }
      },
    });
  };

  // MCP — KANON in the middle, your own tools around it.
  build.net = () => {
    const pile = new Pile(), nodes = [], PEARLS = 12;
    inflate(n * 0.35, 1.6, 1.6, drawK, 0.14, (x, y, z, hit, r, f) => pile.add(x, y, z, hit === 3 ? VOICES[0] : INK, r, 0, f));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.35, at = [Math.cos(a) * 2.15, Math.sin(a) * 1.72, Math.sin(a * 2 + 0.6) * 0.75], colour = VOICES[[0, 1, 3, 2, 4, 0][k]];
      nodes.push(at);
      ball(pile, Math.floor(n * 0.092), at, 0.36, colour, 0.032, k + 1);
      for (let i = 0; i < PEARLS; i++) pile.add(i / PEARLS, 0, 0, colour, i % 3 ? 0.027 : 0.043, 11 + k);
    }
    // Each tool flies in along its own spoke; the last one comes straight up, clear of the caption.
    const from = nodes.map(([x, y], k) => (k === 5 ? [0, -1] : [x / Math.hypot(x, y), y / Math.hypot(x, y)]));
    // A string of pearls runs from each ball to the nearest edge of the K, bending as the ball moves.
    const letter = pile.beads.filter((bead) => bead[5] === 0), ends = nodes.map((at) => {
      const near = letter.reduce((best, [x, y, z]) => { const d = Math.hypot(x - at[0] * 0.62, y - at[1] * 0.62); return d < best[3] ? [x, y, z, d] : best; }, [0, 0, 0, 9]), l = Math.hypot(at[0] - near[0], at[1] - near[1]);
      return [near[0] + ((at[0] - near[0]) / l) * 0.1, near[1] + ((at[1] - near[1]) / l) * 0.1, 0.04];
    });
    const last = new Float32Array(n);
    const home = (k, t, env) => { const away = env.arrive ? 12 * (1 - env.arrive[k]) : 0; return [nodes[k][0] + from[k][0] * away, nodes[k][1] + from[k][1] * away + nod(k, t), nodes[k][2]]; };
    shapes.net = pile.seal(n, {
      live(T, t, { p, tag, s, size }, env) {
        const at = nodes.map((_, k) => home(k, t, env));
        const strings = at.map(([x, y, z], k) => {
          const [ex, ey, ez] = ends[k], l = Math.hypot(ex - x, ey - y, ez - z), dx = (ex - x) / l, dy = (ey - y) / l, dz = (ez - z) / l;
          const bend = (k % 2 ? 0.2 : -0.2) + Math.sin(t * 1.25 + k * 1.9) * 0.16, a = [x + dx * 0.39, y + dy * 0.39, z + dz * 0.39];
          return [a, [(a[0] + ex) / 2 - dy * bend, (a[1] + ey) / 2 + dx * bend, (a[2] + ez) / 2 + 0.14 + Math.cos(t * 0.9 + k) * 0.1], [ex, ey, ez], Math.min(1, 0.35 + (l - 0.39) * 0.6)];
        });
        for (let i = 0; i < n; i++) {
          const o = i * 3, k = tag[i];
          if (k <= 0) { T[o] = p[o]; T[o + 1] = p[o + 1]; T[o + 2] = p[o + 2]; continue; }
          if (k < 11) { const [x, y, z] = at[k - 1], home = nodes[k - 1]; T[o] = p[o] + x - home[0]; T[o + 1] = p[o + 1] + y - home[1]; T[o + 2] = p[o + 2] + z - home[2]; continue; }
          const [a, b, c, slim] = strings[k - 11], u = (p[o] + t * 0.13) % 1, v = 1 - u;
          for (let x = 0; x < 3; x++) T[o + x] = a[x] * v * v + 2 * b[x] * v * u + c[x] * u * u;
          s[i] = size[i] * slim * Math.min(1, Math.min(u, v) * 6) * (env.arrive ? Math.min(1, Math.max(0, env.arrive[k - 11] * 8 - 7)) : 1);
          if (u < last[i]) env.reset?.(i);
          last[i] = u;
        }
      },
    });
    shapes.net.size = Float32Array.from(shapes.net.s);
    shapes.net.balls = nodes.map((_, k) => { const list = []; shapes.net.tag.forEach((v, i) => { if (v === k + 1) list.push(i); }); return list.filter((_, i) => i % 6 === 0); });
    shapes.net.grip = 400; // a tool travels as one ball, however far it comes from
    shapes.net.nodes = (t) => nodes.map(([x, y, z], k) => [x, y + nod(k, t), z]);
  };

  // Five strings across the window, struck one after another.
  build.strings = () => {
    const pile = new Pile(), each = Math.floor((n * 0.96) / 5);
    for (let v = 0; v < 5; v++) for (let i = 0; i < each; i++) pile.add((i / each) * 2 - 1, (2 - v) * 0.2 + (rand() - 0.5) * 0.025, (rand() - 0.5) * 0.03, VOICES[v], 0.014 + rand() ** 4 * 0.03, v + 1);
    shapes.strings = pile.seal(n, {
      live(T, t, { p, tag }, env) {
        for (let i = 0; i < n; i++) {
          const o = i * 3, k = tag[i], u = p[o];
          if (k < 0) { T[o] = p[o]; T[o + 1] = p[o + 1]; T[o + 2] = p[o + 2]; continue; }
          const age = (t * 0.8 - k * 0.36) % 4, amp = Math.exp(-Math.max(0, age) * 0.8) * 0.3 + 0.03 + env.pulse * 0.4;
          T[o] = u * env.half * 1.1; T[o + 1] = p[o + 1] + Math.sin(u * Math.PI * (k + 1) + Math.PI / 2 * (k % 2)) * Math.cos(t * (5 + k)) * amp * (1 - u ** 8); T[o + 2] = p[o + 2] + Math.sin(u * 4 + t) * 0.3;
        }
      },
    });
  };

  // KANON, each letter a voice.
  build.word = () => {
    const pile = new Pile(), w = 900, h = 200, W = 8, H = 1.78;
    const draw = (g) => { g.scale(g.canvas.width / w, g.canvas.height / h); g.font = '800 190px "Geist", "Helvetica Neue", Arial, sans-serif'; const letters = [..."KANON"], wide = letters.map((l) => g.measureText(l).width), gap = 14, all = wide.reduce((a, b) => a + b) + gap * 4; let x = (w - all) / 2; letters.forEach((l, i) => { g.fillStyle = `rgb(${i * 40},0,0)`; g.fillText(l, x, 168); x += wide[i] + gap; }); };
    inflate(n * 0.94, W, H, draw, 0.17, (x, y, z, hit, r, f) => pile.add(x, y, z, VOICES[Math.min(4, hit - 1)], r, Math.min(5, hit), f));
    shapes.word = pile.seal(n, {
      rigid: 1,
      live(T, t, { p, tag }, env) {
        for (let i = 0; i < n; i++) {
          const o = i * 3, k = tag[i], late = env.risen !== undefined && k > env.risen, beat = (t * 1.05 - k * 0.16) % 3.2;
          T[o] = p[o]; T[o + 1] = p[o + 1] - (late ? 5.5 : 0) + (env.hop && k > 0 ? env.hop[k - 1] : k > 0 && beat > 0 && beat < 0.62 ? Math.sin((beat / 0.62) * Math.PI) * 0.42 : 0); T[o + 2] = p[o + 2];
        }
      },
    });
    const { tag, p } = shapes.word;
    shapes.word.centres = [1, 2, 3, 4, 5].map((k) => { let sum = 0, count = 0; tag.forEach((v, i) => { if (v === k) { sum += p[i * 3]; count++; } }); return sum / count; });
  };
  // Each shape is worked out the first time it is asked for, so the page opens without a pause.
  Object.keys(build).forEach((name, i) => Object.defineProperty(shapes, name, {
    configurable: true, enumerable: true,
    get() { seed = 7 + i * 101; grain = Math.sqrt(11500 / n); build[name](); return shapes[name]; },
    set(value) { Object.defineProperty(shapes, name, { value, enumerable: true }); },
  }));
  return shapes;
}
const nod = (k, t) => Math.sin(t * 1.3 + k * 1.05) * 0.09;
