// Building blocks: glyphs, drawn card faces, keys, balls, captions.
import { BEAT } from "./score-map.js";
import { basis, clamp, hex, I, lay, move, mul, poseOf, press, rad, ry, rx, rz, scale, spring } from "./math.js";

export const SANS = '"Geist", "Noto Sans SC"';
export const INK = "#15172c";
export const VOICES = [
  { key: "#ff4a26", deep: "#d92f10", bg: "#ffb7a3", soft: "#ffd9cd" },
  { key: "#ffab00", deep: "#e08600", bg: "#ffd35c", soft: "#ffe59c" },
  { key: "#1f74ff", deep: "#0b52d6", bg: "#9ccaff", soft: "#c9e1ff" },
  { key: "#08bd83", deep: "#009463", bg: "#8fe9c5", soft: "#c0f4de" },
  { key: "#9343ff", deep: "#6d1fd6", bg: "#c9afff", soft: "#e0d1ff" },
].map((v) => ({ ...v, c: hex(v.key), d: hex(v.deep), b: hex(v.bg), s: hex(v.soft) }));
export const PAPER = hex("#fbfbff"), SNOW = hex("#f6f7ff"), WHITE = hex("#f7f8fd"), PINK = hex("#ffb3d1"), NIGHT = hex(INK);

export const sec = (beats) => beats * BEAT;
export const pop = (b, at, f = 2.7, z = 0.36) => spring(sec(b - at), f, z);
export const hit = (b, at, hold) => press(sec(b - at), hold);
export const pulse = (b, sharp = 7) => Math.exp(-sharp * (((b % 1) + 1) % 1));

let engine;
export const attach = (e) => { engine = e; };

// ---------------------------------------------------------------- glyphs as signed distance fields
const CELL = 320, EM = 210, SPREAD = 40;
const glyphs = new Map();
function edt(grid, n) {
  const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (offset, stride) => {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 0; q < n; q++) f[q] = grid[offset + q * stride];
    for (let q = 1; q < n; q++) {
      let s;
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; grid[offset + q * stride] = f[v[k]] + (q - v[k]) ** 2; }
  };
  for (let x = 0; x < n; x++) line(x, n);
  for (let y = 0; y < n; y++) line(y * n, 1);
}
function field(paint) {
  const c = new OffscreenCanvas(CELL, CELL), g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff"; paint(g);
  const px = g.getImageData(0, 0, CELL, CELL).data;
  const inside = new Float64Array(CELL * CELL), outside = new Float64Array(CELL * CELL);
  for (let i = 0; i < inside.length; i++) {
    const a = px[i * 4 + 3] / 255;
    outside[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2;
    inside[i] = a >= 1 ? 1e20 : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  edt(outside, CELL); edt(inside, CELL);
  const data = new Uint8Array(CELL * CELL);
  for (let i = 0; i < data.length; i++) data[i] = clamp(Math.round(127.5 + (127.5 * (Math.sqrt(inside[i]) - Math.sqrt(outside[i]))) / SPREAD), 0, 255);
  return engine.upload({ data, size: CELL }, "sdf");
}
export function glyph(ch, weight = 900) {
  const id = `${weight}${ch}`;
  if (!glyphs.has(id)) {
    const g = new OffscreenCanvas(1, 1).getContext("2d");
    g.font = `${weight} ${EM}px ${SANS}`;
    const width = g.measureText(ch).width / EM;
    glyphs.set(id, { width, tex: field((k) => { k.font = `${weight} ${EM}px ${SANS}`; k.textAlign = "center"; k.textBaseline = "alphabetic"; k.fillText(ch, CELL / 2, CELL / 2 + EM * 0.36); }) });
  }
  return glyphs.get(id);
}
const K_MARK = ["M16.3 0H24.8L27.4 48.1L12 66.3L16.3 0Z", "M73.8 0H89.4C88.2 21.5 76.2 38.2 49.6 50C35.2 63.4 27.6 79.4 26.7 100H10.6C11.4 77.2 19.6 60.8 36 50C59.8 34.4 72.1 19.8 73.8 0Z", "M54.5 54.8C64.2 63.6 74.8 77.5 88.9 100H72.1C64.5 84.8 56.6 70.6 46.8 60.4L54.5 54.8Z"];
export const markPaths = K_MARK;

const letter = (g, m, size, color, o) => ({ kind: 1, m, size: [(size * CELL) / EM, (size * CELL) / EM, size * (o.depth ?? 0.3), 0], tex: g.tex, spread: (size * SPREAD) / EM, bevel: size * (o.bevel ?? 0.05), layers: o.layers ?? 36, color, rough: o.rough ?? 0.22, ...o.extra });
// Inflated 3D letters on a baseline; each letter gets its own motion from `each(i)`.
export function inflated(m, text, size, color, o = {}) {
  const list = [...text].map((ch) => glyph(ch, o.weight ?? 900));
  const track = o.track ?? 0.02;
  let x = -list.reduce((s, g) => s + g.width + track, -track) / 2;
  return list.map((g, i) => {
    const cx = (x + g.width / 2) * size;
    x += g.width + track;
    const e = o.each?.(i) ?? {};
    const s = e.s ?? 1;
    const tint = Array.isArray(color[0]) ? color[i % color.length] : color;
    if (s <= 0.001) return null;
    return letter(g, mul(m, move(cx + (e.x ?? 0), size * 0.36 + (e.y ?? 0), e.z ?? 0), ry(e.ry ?? 0), rz(e.rz ?? 0), scale(s * (e.sx ?? 1), s * (e.sy ?? 1), s)), size, tint, o);
  }).filter(Boolean);
}

// Flat words fixed to the screen. x, y are fractions of the frame height from the centre.
export function caption(cam, text, x, y, size, b, from, o = {}) {
  const pose = basis(cam.eye, cam.target, cam.roll ?? 0);
  const D = 10, unit = 2 * D * Math.tan(rad((cam.fov ?? 32) / 2));
  const m = mul(poseOf(pose), move(0, 0, -D), scale(unit));
  const list = [...text].map((ch) => glyph(ch, o.weight ?? 800));
  const track = o.track ?? 0.01;
  const width = list.reduce((s, g) => s + g.width + track, -track) * size;
  let cx = o.align === "center" ? x - width / 2 : x;
  const items = [];
  list.forEach((g, i) => {
    const s = pop(b, from + i * (o.stagger ?? 0.06), 3.4, 0.52);
    const px = cx + (g.width * size) / 2;
    cx += (g.width + track) * size;
    if (s <= 0.01 || text[i] === " ") return;
    const mm = mul(m, move(px, y - (1 - s) * size * 0.5, 0), scale(Math.max(0.01, s)));
    items.push({ kind: 1, m: mm, size: [(size * CELL) / EM, (size * CELL) / EM, 0, 0], tex: g.tex, spread: (size * SPREAD) / EM, layers: 1, color: o.color ?? NIGHT, glow: 1, fade: o.fade ?? 1 });
  });
  return items;
}

// ---------------------------------------------------------------- drawn faces
const faces = new Map();
export function face(id, w, h, paint, key = "") {
  const old = faces.get(id);
  if (old?.key === key) return old.tex;
  const px = Math.min(260, 1900 / Math.max(w, h));
  const c = old?.c ?? new OffscreenCanvas(Math.round(w * px), Math.round(h * px));
  const g = c.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(px, 0, 0, px, 0, 0);
  g.textBaseline = "alphabetic"; g.lineCap = "round"; g.lineJoin = "round";
  paint(g, w, h);
  const tex = engine.upload(c, "color", old?.tex);
  faces.set(id, { key, tex, c });
  return tex;
}
export const write = (g, text, x, y, size, color = INK, weight = 700, align = "left") => { g.font = `${weight} ${size}px ${SANS}`; g.textAlign = align; g.fillStyle = color; g.fillText(text, x, y); };
export const label = (id, text, w, h, color, size, weight = 800) => face(`label:${id}`, w, h, (g) => write(g, text, w / 2, h / 2 + size * 0.36, size, color, weight, "center"));
export const mark = (color = INK, s = 0.6) => face(`mark:${color}:${s}`, 1, 1, (g) => { g.translate(0.5 - 0.5 * s, 0.5 - 0.5 * s); g.scale(s / 100, s / 100); g.fillStyle = color; for (const d of K_MARK) g.fill(new Path2D(d)); });
export const tick = (color) => face(`tick:${color}`, 1, 1, (g) => { g.strokeStyle = color; g.lineWidth = 0.13; g.beginPath(); g.moveTo(0.28, 0.52); g.lineTo(0.44, 0.67); g.lineTo(0.73, 0.35); g.stroke(); });
export const picture = (id, image, s = 0.6) => face(`pic:${id}`, 1, 1, (g) => g.drawImage(image, 0.5 - s / 2, 0.5 - s / 2, s, s));

// ---------------------------------------------------------------- solids
export const slab = (m, w, h, d, r, color, o = {}) => { const rr = Math.min(r, w / 2, h / 2); return { m, size: [w, h, d, rr], bevel: Math.min(o.bevel ?? 0.06, rr, d / 2), color, ...o }; };
export const card = (m, w, h, tex, o = {}) => slab(m, w, h, o.d ?? 0.2, o.r ?? 0.34, o.color ?? PAPER, { tex, rough: 0.5, coat: 0.7, bevel: 0.05, ...o });

// A big soft key in its tray. `down` is 0 at rest, 1 fully pressed.
export function key(x, z, w, voice, legend, down = 0, o = {}) {
  const y = o.y ?? 0, lift = w * 0.36, cap = w * 0.42;
  const sq = 1 + 0.05 * Math.max(0, down);
  const base = lay(x, y + w * 0.06, z, o.yaw ?? 0);
  return [
    slab(base, w * 1.14, w * 1.14, w * 0.12, w * 0.33, voice.d, { bevel: w * 0.05, rough: 0.45 }),
    slab(mul(lay(x, y + lift - down * w * 0.17, z, o.yaw ?? 0), scale(sq, sq, 1 - 0.1 * Math.max(0, down))), w, w, cap, w * 0.3, voice.c, { bevel: w * 0.13, rough: 0.2, dish: -0.32, tex: legend }),
  ];
}
export const keyTop = (w) => w * 0.57;

// Ball that lands on each [beat, x, y, z], flying ballistically in between.
export function ball(b, hits, r = 0.42, o = {}) {
  const G = o.gravity ?? 13;
  const first = hits[0], last = hits.at(-1);
  let p, v = 0, near;
  if (b < first[0]) { const d = first[0] - b; p = [first[1] - (o.enter?.[0] ?? 0) * d, first[2] + 0.5 * G * d * d + (o.enter?.[1] ?? 2) * d, first[3] - (o.enter?.[2] ?? 0) * d]; v = G * d; near = d; }
  else if (b >= last[0]) { const d = b - last[0], v0 = o.exit?.[1] ?? 6; p = [last[1] + (o.exit?.[0] ?? 0) * d, last[2] + Math.max(0, v0 * d - 0.5 * G * d * d), last[3] + (o.exit?.[2] ?? 0) * d]; v = v0 * d > 0.5 * G * d * d ? Math.abs(v0 - G * d) : 0; near = d; }
  else {
    const i = hits.findIndex((h, n) => b >= h[0] && b < hits[n + 1][0]);
    const a = hits[i], c = hits[i + 1], T = c[0] - a[0], d = b - a[0], u = d / T;
    const g = T > 1.3 ? (G * 1.69) / (T * T) : G;
    const vy = (c[2] - a[2]) / T + 0.5 * g * T;
    p = [a[1] + (c[1] - a[1]) * u, a[2] + vy * d - 0.5 * g * d * d, a[3] + (c[3] - a[3]) * u];
    v = Math.abs(vy - g * d); near = Math.min(d, T - d);
  }
  const squash = 0.36 * Math.exp(-((near / 0.045) ** 2)), stretch = Math.min(0.2, v * 0.014) * (1 - Math.exp(-near * 14));
  const sy = 1 - squash + stretch, sx = 1 / Math.sqrt(sy);
  return { ...sphere(mul(move(p[0], p[1] + r * sy, p[2]), scale(sx, sy, sx)), r, o.color ?? VOICES[0].c, o), at: p };
}
export const sphere = (m, r, color, o = {}) => ({ m, size: [2 * r, 2 * r, 2 * r, r], bevel: r, color, rough: 0.14, coat: 1.1, ...o });
export const toggle = (m, on, voice, w = 1.15) => {
  const h = w * 0.58, off = hex("#d9dce6");
  return [
    slab(m, w, h, h * 0.34, h / 2, off.map((v, i) => v + (voice.c[i] - v) * clamp(on)), { bevel: h * 0.12, rough: 0.3 }),
    slab(mul(m, move((on - 0.5) * (w - h), 0, h * 0.3)), h * 0.82, h * 0.82, h * 0.42, h * 0.41, WHITE, { bevel: h * 0.17, rough: 0.2 }),
  ];
};
export { hex, I, lay, move, mul, rx, ry, rz, scale };
