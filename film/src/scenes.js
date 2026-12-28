// Every shot in the film. A shot gets its local time in beats and returns camera, light and objects.
import { SHOTS } from "./score-map.js";
import { around, clamp, inOut, mix, out, rng, smooth } from "./math.js";
import {
  ball, caption, card, SNOW, face, hex, hit, inflated, INK, key, keyTop, label, lay, mark, move, mul, NIGHT, PAPER, picture, PINK,
  pop, rx, ry, rz, scale, sec, slab, sphere, tick, toggle, VOICES as V, WHITE, write,
} from "./parts.js";

const logos = new Map();
const LOGOS = "nvidia apple google microsoft tesla amazon meta netflix nike starbucks visa mastercard toyota sony spotify adobe intel amd tsmc samsung cocacola mcdonalds bmw ferrari airbnb uber shopify salesforce oracle ibm cisco qualcomm broadcom arm paypal coinbase boeing airbus fedex ups shell hermes adidas puma lenovo xiaomi baidu bilibili meituan alibabadotcom nintendo ea unity roblox snapchat pinterest reddit dropbox figma gitlab mongodb snowflake cloudflare datadog twilio zoom hp dell micron nxp siemens sap ford honda volkswagen porsche mercedes caterpillar walmart target ebay etsy duolingo".split(" ");
export async function load() {
  await Promise.all(LOGOS.map(async (name) => {
    const svg = await (await fetch(`../../apps/web/public/logos/${name}.svg`)).text();
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace("<svg ", '<svg width="512" height="512" '))}`;
    await img.decode();
    logos.set(name, img);
  }));
}
const logo = (name) => picture(name, logos.get(name), 0.56);

// Fast arrival, slow drift: the camera whips in on the cut and keeps breathing.
const whip = (b, len, a, z, drift = 0.18) => mix(a, z, (1 - drift) * out(b / 1.1) + drift * clamp(b / len));
const orbit = (target, dist, yaw, pitch, o = {}) => ({ eye: around(target, dist, yaw, pitch), target, fov: 30, aperture: 0.07, ...o });
// A quick push-in on the beat, in place of a cut.
const punch = (b, at, by = 0.84) => 1 - (1 - by) * out((b - at) / 0.3);
const DIGIT = [0, 1, 2, 3, 4].map((i) => () => label(`digit${i}`, String(i + 1), 1, 1, "#ffffff", 0.6, 800));
const STEP = ["看生意", "想风险", "查原文", "算价格", "定规则"];

// ---------------------------------------------------------------- one key, very close, colour on colour
function macro(i, b, view) {
  const v = V[i], w = 3, down = hit(b, 0.02, 0.09);
  const views = [
    orbit([0, 0.9, 0], 9.5, whip(b, 1, 60, 34), whip(b, 1, 10, 22)),
    orbit([0, 0.8, 0], 10.5, whip(b, 1, -30, 12), whip(b, 1, 88, 74), { roll: whip(b, 1, 0.5, 0.12) }),
    orbit([0, 1.1, 0], 8.6, whip(b, 1, -70, -42), whip(b, 1, 4, 13), { roll: -0.06 }),
    orbit([0, 0.8, 0], 9.4, whip(b, 1, 130, 28), whip(b, 1, 40, 46), { roll: 0.1 }),
    orbit([0, 0.9, 0], 8.8, whip(b, 1, -10, -24), whip(b, 1, 60, 30), { roll: -0.1 }),
  ];
  return { bg: v.b, cam: { ...views[view ?? i], aperture: 0.12 }, items: [...key(0, 0, w, v, DIGIT[i](), down), ball(b, [[0, 0, keyTop(w) - 0.25, 0]], 0.62, { color: i === 0 ? WHITE : V[0].c, gravity: 26, exit: [0.4, 9, 0] })] };
}

// ---------------------------------------------------------------- opening
function drop(b) {
  const w = 3, landed = b - 1;
  const y = landed < 0 ? 15 * landed * landed + 5 * -landed : 0;
  const k = landed > 0 ? Math.exp(-5 * landed) * Math.cos(15 * landed) : 0;
  const hits = [[2, 0, keyTop(w), 0], [2.75, 0, keyTop(w), 0], [3.25, 0, keyTop(w), 0], [3.5, 0, keyTop(w), 0]];
  const down = Math.max(...hits.map(([t], i) => hit(b, t, 0.01) * (0.5 - i * 0.09)), 0) + 0.7 * Math.max(0, k);
  const items = b < 0.35 ? [] : key(0, 0, w, V[0], mark("#ffffff", 0.5), down, { y });
  if (b > 1.2) items.push(ball(b, hits, 0.5, { color: WHITE, gravity: 11 }));
  return { bg: SNOW, cam: orbit([0, 1.1 + 0.4 * Math.exp(-b), 0], 10.6 - 1.4 * smooth(b / 4), whip(b, 4, -40, -20, 0.5), whip(b, 4, 12, 24, 0.5)), items };
}

const WORDS = [["看懂", V[2].b, V[2].c, [0, 0.25]], ["一家公司", V[1].b, V[0].c, [0, 0.25, 0.5, 0.75]], ["也可以", PINK, V[4].c, [0, 0.25, 0.5]], ["很轻快", V[3].b, WHITE, [0, 0.25, 0.5]]];
function type(b) {
  const n = Math.min(3, Math.floor(b / 2)), x = b - n * 2;
  const [text, bg, color, beats] = WORDS[n];
  const size = [4.4, 3.1, 3.7, 3.7][n], count = text.length;
  const each = (i) => {
    const p = pop(x, beats[i] - 0.1, 2.9, 0.33);
    const hop = Math.max(0, Math.sin(Math.PI * clamp((x - 1 - i * 0.14) / 0.5))) * 0.8;
    return { s: Math.max(0.001, Math.min(1, p * 1.6)), y: (1 - p) * 2.4 + hop, sy: 1 + (p - 1) * 0.35, rz: (1 - p) * (i % 2 ? 0.5 : -0.5), ry: n === 3 ? (1 - out((x - beats[i]) / 0.9)) * 3 : 0 };
  };
  const cams = [
    orbit([0, 1.8, 0], 13.6 * punch(x, 1, 0.9), whip(x, 2, -50, -22), whip(x, 2, 3, 12)),
    orbit([0, 1.4, 0], 16.4 * punch(x, 1.25, 0.93), whip(x, 2, 52, 20), whip(x, 2, 50, 30), { roll: whip(x, 2, 0.3, 0.05) }),
    orbit([-0.4, 1.7, 0], 14.6 * punch(x, 1, 0.92), whip(x, 2, -8, -26), whip(x, 2, 2, 5), { roll: -0.07 }),
    orbit([0, 1.7, 0], 15 * punch(x, 1, 0.9), whip(x, 2, 60, 14), whip(x, 2, 30, 20), { roll: whip(x, 2, -0.25, 0.04) }),
  ];
  const items = inflated(move(0, 0, 0), text, size, color, { depth: 0.34, bevel: 0.055, each });
  const xs = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * size * 1.02);
  const hops = xs.map((px, i) => [1 + i * 0.14 + 0.02, px, size * 0.84 + 0.15, 0]);
  items.push(ball(x, [[0.4, xs[0] - size * 0.95, 0, 0.6], ...hops], 0.42, { color: n === 1 ? V[2].c : V[0].c, gravity: 30, exit: [5, 8, 0] }));
  return { bg, cam: cams[n], items };
}

// ---------------------------------------------------------------- every company is a little key
const COLS = 15, ROWS = 11;
const order = (() => { const r = rng(12); return Array.from({ length: COLS * ROWS }, (_, i) => ({ n: i, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.n); })();
function tiles(T, o = {}) {
  const items = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    const cx = i % COLS, cz = Math.floor(i / COLS), x = (cx - (COLS - 1) / 2) * 1.62, z = (cz - (ROWS - 1) / 2) * 1.62;
    const d = Math.hypot(x, z);
    const born = pop(T, 0.05 + d * 0.07, 2.4, 0.4) * (o.clear !== undefined && o.hero !== i ? 1 - smooth((o.clear - 0.1 - d * 0.06) / 0.35) : 1);
    if (born <= 0.01) continue;
    let y = 0;
    for (let w = Math.max(0, Math.floor(T) - 1); w <= Math.floor(T); w++) { const q = d + 2.8 - (T - w) * 10; y += 1.15 * Math.exp(-q * q * 0.35) * Math.exp(-(T - w) * 0.7) * (w === 0 ? 0.3 : 1); }
    if (o.hero === i) y += o.lift;
    const slot = order[i], tinted = slot % 9 === 4;
    const v = V[slot % 5];
    const spin = o.hero === i ? o.spin : 0;
    items.push(slab(mul(move(x, 0.2 + y, z), ry(spin), rx(-Math.PI / 2 + (o.hero === i ? o.tilt : 0)), scale(born * (o.hero === i ? o.grow : 1))), 1.32, 1.32, 0.42, 0.36, tinted && o.hero !== i ? v.c : WHITE, { bevel: 0.12, rough: 0.28, dish: -0.15, tex: tinted && o.hero !== i ? mark("#ffffff", 0.46) : logo(LOGOS[o.hero === i ? 0 : slot % LOGOS.length]) }));
  }
  return items;
}
const wide = { shadow: { at: [0, 0, 0], radius: 16 } };
const fieldShot = (b) => ({ bg: V[2].b, ...wide, cam: orbit([whip(b, 4, -3, 1.5, 0.6), 0, 0.5], 17, whip(b, 4, -70, 25, 0.55), whip(b, 4, 12, 24, 0.5), { fov: 34, aperture: 0.16 }), items: tiles(b) });
const topShot = (b) => ({ bg: V[1].b, ...wide, cam: orbit([0, 0, 0], whip(b, 2, 27, 19), 0.001, 89.5, { roll: whip(b, 2, 0.9, 0.18, 0.35), fov: 34 }), items: tiles(b + 4) });
const macroShot = (b) => ({ bg: PINK, ...wide, cam: orbit([mix(-3, 3, b / 2), 0.4, 1], 10.5, whip(b, 2, 30, -30), whip(b, 2, 10, 27), { fov: 30, aperture: 0.13, roll: 0.06 }), items: tiles(b + 6) });
function pick(b) {
  const hero = 5 * COLS + 7, up = pop(b, 0, 1.7, 0.42), down = hit(b, 2, 0.12);
  const lift = 3.4 * up - 0.9 * down, spin = Math.PI * 2 * out(b / 1.7);
  const cam = orbit([1.45, 3.3, 0], whip(b, 4, 16, 9.4, 0.2) * punch(b, 2, 0.92), whip(b, 4, -70, 14, 0.3), whip(b, 4, 55, 30, 0.2), { aperture: 0.1 });
  return { bg: V[4].b, shadow: { at: [0, 1, 0], radius: 12 }, cam, items: [...tiles(9 + b * 0.35, { hero, lift, spin, clear: b, tilt: 0.55 * up, grow: 1 + 0.75 * up }), ball(b, [[2, 0, 3.4 + 0.45, 0.1]], 0.36, { gravity: 20, exit: [1.2, 8, 0] })], overlay: [...caption(cam, "先挑一家", 0.02, 0.08, 0.135, b, 0.8), ...caption(cam, "你好奇的。", 0.02, -0.09, 0.135, b, 1.15, { color: V[4].d })] };
}

function row(downs, o = {}) {
  return V.flatMap((v, i) => key((i - 2) * 2.9, o.z ?? 0, 2.3, v, DIGIT[i](), downs[i] ?? 0, { y: o.ys?.[i] ?? 0 }));
}
function five(b) {
  const times = [1, 1.5, 2, 2.5, 3];
  const downs = times.map((t) => hit(b, t, 0.05));
  const ys = times.map((_, i) => 6 * (1 - pop(b, i * 0.1, 2.3, 0.42)));
  const items = row(downs, { ys });
  STEP.forEach((text, i) => { const s = pop(b, times[i], 3, 0.4); if (s > 0.02) items.push(...inflated(mul(move((i - 2) * 2.9, 0.03, 2.75), rx(-Math.PI / 2), scale(Math.max(0.01, s))), text, 0.72, V[i].d, { depth: 0.12, bevel: 0.03, layers: 12 })); });
  items.push(ball(b, times.map((t, i) => [t, (i - 2) * 2.9, keyTop(2.3) - 0.12, 0]), 0.46, { color: NIGHT, gravity: 30, exit: [6, 9, 0], enter: [4, 4, 0] }));
  return { bg: SNOW, shadow: { at: [0, 0, 0], radius: 11 }, cam: orbit([whip(b, 4, -2, 0, 0.4), 0.7, 1.1], 16.4, whip(b, 4, -44, 8, 0.5), whip(b, 4, 16, 40, 0.4), { fov: 32 }), items };
}

// ---------------------------------------------------------------- five steps
const QUALITY = ["客户离不开它", "能自己定价", "利润变成现金"];
function quality(b, wide2 = b >= 4) {
  if (b < 1) return macro(0, b);
  const flips = [2, 3, 5], done = pop(b, 6, 2.6, 0.32);
  const tex = face("quality", 6.4, 4.6, (g) => {
    write(g, "商业质量", 0.5, 0.86, 0.42, INK, 800);
    QUALITY.forEach((t, i) => { g.fillStyle = V[0].soft; g.beginPath(); g.roundRect(0.36, 1.24 + i * 1.06, 5.68, 0.88, 0.3); g.fill(); write(g, t, 0.68, 1.82 + i * 1.06, 0.38, INK, 700); });
  });
  const x = b - 1, rise = pop(b, 1, 2, 0.45);
  const G = mul(move(wide2 ? 1.95 : 0, 2.7 + (1 - rise) * -4, 0), rx(-0.2), ry(wide2 ? -0.22 : 0));
  const items = [card(G, 6.4, 4.6, tex)];
  flips.forEach((t, i) => items.push(...toggle(mul(G, move(2.2, 2.3 - 1.68 - i * 1.06, 0.2 + 0.12 * hit(b, t, 0.03))), pop(b, t, 3.4, 0.45), V[0], 1.05)));
  if (done > 0.01) items.push(slab(mul(G, move(3.1, 2.2, 0.45), rz(-0.2 + (1 - done) * 2), scale(done)), 1.5, 1.5, 0.5, 0.75, V[3].c, { bevel: 0.2, tex: tick("#ffffff"), rough: 0.2 }));
  const p = (i) => { const q = mul(G, move(1.95, 2.3 - 1.4 - i * 1.06, 0.5)); return [q[12], q[13], q[14]]; };
  items.push(ball(b, flips.map((t, i) => [t, ...p(i)]), 0.3, { color: V[0].c, gravity: 14, exit: [2, 7, 3] }));
  const cam = wide2 ? orbit([0, 2.85, 0], 13.9 * punch(b, 6, 0.96), whip(b - 4, 4, 34, 3, 0.3), whip(b - 4, 4, 28, 8, 0.2)) : orbit([1.5, 3, 0], whip(x, 3, 13, 8.6, 0.35), whip(x, 3, -70, 34, 0.3), whip(x, 3, 30, 10, 0.3), { aperture: 0.13, roll: 0.05 });
  return { bg: V[0].s, wall: -3.4, cam, items, overlay: wide2 ? [...caption(cam, "生意好不好，", -0.78, 0.07, 0.105, b, 4.05), ...caption(cam, "一条一条过。", -0.78, -0.065, 0.105, b, 4.5, { color: V[0].d })] : [] };
}

const RISK = [["需求变慢", "增速", "两个季度"], ["对手追上", "份额", "一年"], ["客户自研", "订单", "六个月"]];
function risk(b, wide2 = b >= 4) {
  if (b < 1) return macro(1, b);
  const flips = [2, 3, 4], hops = [5, 6, 7];
  const items = [];
  RISK.forEach(([title, metric, term], i) => {
    const front = face(`risk${i}f`, 2.8, 3.8, (g) => { write(g, "如果", 0.34, 0.72, 0.34, "#ffffff", 700); write(g, title.slice(0, 2), 0.34, 2.42, 0.86, "#ffffff", 900); write(g, title.slice(2), 0.34, 3.38, 0.86, "#ffffff", 900); });
    const back = face(`risk${i}b`, 2.8, 3.8, (g) => {
      write(g, title, 0.32, 0.66, 0.36, INK, 800);
      [["看什么", metric], ["多久", term]].forEach(([k, v], n) => { g.fillStyle = V[1].soft; g.beginPath(); g.roundRect(0.26, 1 + n * 1.28, 2.28, 1.12, 0.26); g.fill(); write(g, k, 0.46, 1.4 + n * 1.28, 0.24, "#8a5200", 600); write(g, v, 0.46, 1.88 + n * 1.28, 0.42, INK, 800); });
    });
    const s = pop(b, 1 + i * 0.25, 2.2, 0.42), turn = pop(b, flips[i], 1.5, 0.42), dip = hit(b, flips[i], 0.02) * 0.3 + hit(b, hops[i], 0.02) * 0.45;
    const m = mul(move((i - 1) * 3.25, 1.95 - dip * 0.5 + (1 - s) * 6, i === 1 ? 0.25 : 0), ry((i - 1) * -0.12 + Math.PI * turn), scale(1, 1 - dip * 0.14, 1));
    items.push(slab(m, 2.8, 3.8, 0.24, 0.36, V[1].c, { bevel: 0.07, tex: front, rough: 0.35 }), slab(mul(m, ry(Math.PI), move(0, 0, 0.02)), 2.8, 3.8, 0.24, 0.36, PAPER, { bevel: 0.07, tex: back, rough: 0.5 }));
  });
  const top = 3.72;
  items.push(ball(b, [[2, -3.25, top, 0], [3, 0, top, 0.25], [4, 3.25, top, 0], [5, -3.25, top, 0], [6, 0, top, 0.25], [7, 3.25, top, 0]], 0.36, { color: V[0].c, gravity: 5, exit: [5, 6, 0], enter: [2, 2, 0] }));
  const cam = wide2 ? orbit([0, 2.9, 0], 14.2 * punch(b, 6, 0.95), whip(b - 4, 4, -50, -10, 0.35), whip(b - 4, 4, 34, 8, 0.2)) : orbit([0, 2.3, 0], whip(b - 1, 3, 18, 12.5, 0.3), whip(b - 1, 3, 62, 24, 0.4), whip(b - 1, 3, 4, 14, 0.3), { roll: -0.05, aperture: 0.12 });
  return { bg: V[1].s, wall: -4.5, cam, items, overlay: wide2 ? caption(cam, "哪里会错，先写下来。", 0, 0.39, 0.115, b, 4.05, { align: "center" }) : [] };
}

function source(b, wide2 = b >= 3) {
  if (b < 1) return macro(2, b);
  const x = b - 1;
  const paper = face("paper", 5, 6.4, (g) => {
    write(g, "年度报告", 0.5, 0.82, 0.42, INK, 800); write(g, "第 42 页", 4.5, 0.8, 0.24, "#7b8094", 600, "right");
    const r = rng(5);
    for (let i = 0; i < 11; i++) { if (i === 4 || i === 5) continue; g.fillStyle = "#dfe4f0"; g.beginPath(); g.roundRect(0.5, 1.3 + i * 0.43, i % 4 === 3 ? 2.4 : 3.6 + r() * 0.4, 0.17, 0.085); g.fill(); }
    write(g, "营业收入同比增长 18%", 0.5, 3.44, 0.36, INK, 700);
  });
  const rise = pop(b, 1, 1.9, 0.5), mk = out((b - 2) / 0.7), chip = pop(b, 3, 2.2, 0.36), tag = pop(b, 5, 2.8, 0.36);
  const G = mul(move(wide2 ? 2.7 : 0, 3.3 - (1 - rise) * 7, -0.4), ry(wide2 ? -0.42 : 0.1), rx(-0.08));
  const items = [card(G, 5, 6.4, paper, { d: 0.16, r: 0.22 })];
  if (mk > 0) items.push(slab(mul(G, move(-2.12 + (4.1 * mk) / 2, -0.13, 0.1)), Math.max(0.3, 4.1 * mk), 0.56, 0.07, 0.16, hex("#ffe14d"), { bevel: 0.03, rough: 0.6, coat: 0.3, tex: face("marked", 4.1, 0.56, (g) => write(g, "营业收入同比增长 18%", 0.12, 0.405, 0.36, INK, 700)) }));
  if (mk > 0 && mk < 0.999) items[items.length - 1].tex = undefined;
  const from = mul(G, move(-2.1, -0.1, 0.3));
  const a = [from[12], from[13], from[14]], z = [-2.5, 2.55, 1.7];
  const c = mix(a, z, Math.min(1.2, chip));
  if (chip > 0.01) {
    for (let i = 1; i < 9; i++) { const u = i / 9, q = mix(a, c, u); items.push(sphere(move(q[0], q[1] + Math.sin(Math.PI * u) * 0.55 + 0.12 * Math.sin(b * 6.28 - i * 0.7), q[2]), 0.085 * Math.min(1, chip), V[2].c)); }
    const bob = 0.1 * Math.sin(b * Math.PI);
    const C = mul(move(c[0], c[1] + bob, c[2]), ry(0.24 + (1 - chip) * 2), scale(Math.min(1.15, chip)));
    items.push(slab(C, 3.5, 1.7, 0.42, 0.55, V[2].c, { bevel: 0.16, rough: 0.22, tex: face("chip", 3.5, 1.7, (g) => write(g, "+18%", 1.75, 1.2, 1.0, "#ffffff", 800, "center")) }));
    if (tag > 0.01) items.push(slab(mul(C, move(0.2, -1.32, 0.2), rz((1 - tag) * -0.8), scale(tag)), 3, 0.78, 0.24, 0.39, WHITE, { bevel: 0.1, tex: face("tag", 3, 0.78, (g) => { g.fillStyle = V[2].key; g.beginPath(); g.arc(0.45, 0.39, 0.11, 0, 7); g.fill(); write(g, "年报 · 第 42 页", 0.7, 0.51, 0.32, INK, 700); }) }));
  }
  items.push(ball(b, [[2, 2.6, 0, 2], [3, -0.2, 0, 2.4], [4, 0.1, 0, 2.6], [5, -0.1, 0, 2.4], [6, 0.1, 0, 2.6], [7, 0, 0, 2.6]], 0.36, { color: V[0].c, exit: [3, 6, 0] }));
  const cam = wide2 ? orbit([0.45, 3.15, 0], 14.6 * punch(b, 5, 0.94), whip(b - 3, 5, 55, 2, 0.3), whip(b - 3, 5, 26, 7, 0.2)) : orbit([0.3, 3.1, 0], whip(x, 2, 14, 7.6, 0.4), whip(x, 2, -64, -26, 0.4), whip(x, 2, 40, 14, 0.3), { roll: 0.08, aperture: 0.12 });
  return { bg: V[2].s, wall: -5, cam, items, overlay: wide2 ? [...caption(cam, "每个数字，", -0.8, 0.29, 0.105, b, 3.3), ...caption(cam, "都有出处。", -0.8, 0.155, 0.105, b, 3.75, { color: V[2].d })] : [] };
}

const HEIGHTS = [[1, [1.2, 1.9, 2.6]], [2, [1.6, 2.2, 3.1]], [3, [1.1, 2.9, 3.9]], [4, [1.9, 2.5, 4.6]], [5, [1.3, 3.3, 4.1]], [6, [2.1, 3.0, 5.2]], [7, [1.7, 3.5, 5.6]]];
const levels = (b) => [0, 1, 2].map((i) => HEIGHTS.reduce((h, [t, list], n) => h + (list[i] - (n ? HEIGHTS[n - 1][1][i] : 0)) * pop(b, t + 0.03, 2.3, 0.32), 0));
function value(b, wide2 = b >= 4) {
  if (b < 1) return macro(3, b);
  const h = levels(b), xs = [-2.6, 0, 2.6];
  const shades = [hex("#7fe3bd"), V[3].c, V[3].d];
  const items = xs.flatMap((x, i) => { const y = Math.max(0.5, h[i]); return [slab(mul(move(x, y / 2, 0), rx(-Math.PI / 2)), 1.9, 1.9, y, 0.55, shades[i], { bevel: 0.2, rough: 0.22, dish: -0.2 }), ...inflated(lay(x, 0.03, 2.05), ["悲观", "中性", "乐观"][i], 0.78, V[3].d, { depth: 0.1, bevel: 0.03, layers: 10 })]; });
  const settled = (t, i) => HEIGHTS.filter(([at]) => at < t).at(-1)[1][i] - 0.05;
  const hop = [[2, 0], [3, 1], [4, 2], [5, 1], [6, 2]].map(([t, i]) => [t, xs[i], settled(t, i), 0]);
  items.push(ball(b, [...hop, [7, 5.4, 0, 1]], 0.42, { color: V[0].c, exit: [3, 6, 1] }));
  const knob = HEIGHTS.reduce((s, [t], n) => s + (n ? (n % 2 ? 0.5 : -0.24) * pop(b, t, 2, 0.6) : 0), 0.12), kx = mix(-3.2, 3.2, clamp(knob));
  items.push(slab(lay(0, 0.1, 3.6), 7.2, 0.36, 0.2, 0.18, WHITE, { bevel: 0.08 }), slab(lay((-3.6 + kx) / 2, 0.14, 3.6), Math.max(0.4, kx + 3.6), 0.36, 0.2, 0.18, V[3].c, { bevel: 0.08 }), sphere(move(kx, 0.42, 3.6), 0.42, WHITE, { rough: 0.2 }));
  const cam = wide2 ? orbit([-1.9, 2.15, 0.5], 17.4 * punch(b, 6, 0.96), whip(b - 4, 4, 65, 18, 0.35), whip(b - 4, 4, 8, 17, 0.2)) : orbit([0, 1.5, 1], whip(b - 1, 3, 17, 13, 0.3), whip(b - 1, 3, -75, -30, 0.45), whip(b - 1, 3, 60, 26, 0.35), { roll: -0.06, aperture: 0.1 });
  return { bg: V[3].s, shadow: { at: [0, 0, 1], radius: 10 }, cam, items, overlay: wide2 ? [...caption(cam, "价格里，", -0.8, 0.33, 0.105, b, 4.05), ...caption(cam, "装了多少期待？", -0.8, 0.195, 0.105, b, 4.4, { color: V[3].d })] : [] };
}

const RULES = [["单只仓位，最多 10%", 4], ["跌破证伪线，就复核", 1], ["每个季度，回看一次", 2]];
function rule(b, wide2 = b >= 4) {
  if (b < 1) return macro(4, b);
  const falls = [1, 2, 3];
  const load2 = 0.6 * hit(b, 4.5, 0.03) + 0.4 * hit(b, 6, 0.03);
  const items = RULES.flatMap(([text, voice], i) => {
    const d = b - falls[i];
    if (d < -0.8) return [];
    const y0 = d < 0 ? 11 * d * d + 3 * -d : 0, wob = d > 0 ? Math.exp(-5 * d) * Math.cos(16 * d) : 0;
    const squash = 1 - 0.16 * Math.max(0, wob) - 0.1 * load2, h = 1.3;
    const tex = face(`rule${i}`, 6.6, 1.3, (g) => { g.fillStyle = "rgba(255,255,255,.92)"; g.beginPath(); g.arc(0.72, 0.65, 0.3, 0, 7); g.fill(); write(g, String(i + 1), 0.72, 0.79, 0.4, V[voice].deep, 800, "center"); write(g, text, 1.3, 0.83, 0.52, "#ffffff", 800); });
    return [slab(mul(move((i - 1) * 0.22, i * h * squash + (h * squash) / 2 + y0, 0), ry([0.1, -0.08, 0.05][i] + (d < 0 ? d * 0.8 : 0)), scale(1 + (1 - squash) * 0.3, squash, 1)), 6.6, h, 1.7, 0.42, V[voice].c, { bevel: 0.2, rough: 0.24, tex })];
  });
  items.push(ball(b, [[4.5, 0.4, 3.75, 0], [6, 0.2, 3.75, 0], [7, 0.2, 3.85, 0]], 0.5, { color: V[0].c, gravity: 8, exit: [0, 3, 0] }));
  const cam = wide2 ? orbit([-2.5, 2.5, 0], 15 * punch(b, 6, 0.93), whip(b - 4, 4, -44, -14, 0.35), whip(b - 4, 4, 30, 10, 0.2)) : orbit([0, 1.9, 0], whip(b - 1, 3, 16, 12.5, 0.3), whip(b - 1, 3, 58, 28, 0.4), whip(b - 1, 3, 2, 12, 0.3), { roll: 0.05, aperture: 0.1 });
  return { bg: V[4].s, cam, items, overlay: wide2 ? [...caption(cam, "规则先定好，", -0.8, 0.33, 0.105, b, 4.05), ...caption(cam, "心就不慌。", -0.8, 0.195, 0.105, b, 4.6, { color: V[4].d })] : [] };
}

// ---------------------------------------------------------------- the Agent
const bubble = (m, text, w, color, ink, s) => slab(mul(m, scale(Math.max(0.01, s))), w, 1.25, 0.36, 0.6, color, { bevel: 0.15, rough: 0.28, tex: face(`say:${text}`, w, 1.25, (g) => write(g, text, w / 2, 0.8, 0.46, ink, 700, "center")) });
function agent(b) {
  const say = pop(b, 1, 2.6, 0.36), re = pop(b, 2, 2.6, 0.36), re2 = pop(b, 2.5, 2.6, 0.36);
  const wob = b > 0 ? Math.exp(-3.5 * b) * Math.cos(13 * b) : 0, sy = 1 - 0.28 * wob, y = b < 0 ? 0 : 0.18 * Math.abs(Math.sin(b * Math.PI));
  const items = [sphere(mul(move(-3.3, 1.7 * sy + y, 0), scale(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy))), 1.7, WHITE, { iris: 1, rough: 0.1, coat: 1.6 })];
  if (say > 0.01) items.push(bubble(mul(move(3.1, 4.7, 0), rz(0.03 + (1 - say) * 0.5)), "帮我找找反面证据", 5.2, V[2].c, "#ffffff", say));
  if (re > 0.01) items.push(bubble(mul(move(1.9, 3.1, 0.5), rz((1 - re) * -0.5)), "找到 3 条", 3.4, WHITE, INK, re));
  if (re2 > 0.01) items.push(bubble(mul(move(2.7, 1.5, 0.8), rz((1 - re2) * -0.5)), "都附上了原文出处", 5, WHITE, INK, re2));
  const cam = orbit([0.35, 3.05, 0], whip(b, 4, 20, 13.6, 0.2) * punch(b, 2.5, 0.95), whip(b, 4, 50, -8, 0.35), whip(b, 4, 2, 8, 0.3), { roll: whip(b, 4, 0.2, 0) });
  return { bg: PINK, wall: -5, cam, items, overlay: caption(cam, "再叫上你的 Agent", 0, 0.395, 0.11, b, 0.3, { align: "center", stagger: 0.05 }) };
}

const bits = (() => { const r = rng(77); return Array.from({ length: 90 }, () => ({ a: r() * 6.283, v: 3 + r() * 7, up: 9 + r() * 9, spin: r() * 9 - 4, c: Math.floor(r() * 5), s: 0.16 + r() * 0.2, round: r() < 0.4 })); })();
function approve(b) {
  const at = 1.5, down = hit(b, at, 0.1), t = b - at - 0.05;
  const tex = face("revise", 7, 3.1, (g) => {
    write(g, "建议修改 · 长期利润率", 0.5, 0.78, 0.36, "#6a6f85", 700);
    write(g, "32%", 0.5, 2.3, 1.05, "#b3b8c8", 800); g.strokeStyle = "#b3b8c8"; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0.42, 1.95); g.lineTo(2.55, 1.95); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.moveTo(3.05, 1.95); g.lineTo(3.75, 1.95); g.moveTo(3.5, 1.7); g.lineTo(3.75, 1.95); g.lineTo(3.5, 2.2); g.stroke();
    write(g, "29%", 4.15, 2.3, 1.05, V[3].deep, 800);
  });
  const rise = pop(b, 0, 2.2, 0.45), T = -0.95;
  const items = [card(mul(move(0, 3.75 + (1 - rise) * 5, -0.9), rx(-0.14)), 7, 3.1, tex)];
  const button = (x, w, text, v, d, color) => [slab(mul(move(x, 0.62, 1.3), rx(T)), w * 1.05, 1.75, 0.4, 0.7, v, { bevel: 0.12 }), slab(mul(move(x, 0.62, 1.3), rx(T), move(0, 0, 0.45 - 0.3 * d)), w, 1.6, 0.66, 0.64, color, { bevel: 0.24, rough: 0.18, dish: -0.12, tex: face(`btn:${text}`, w, 1.6, (g) => write(g, text, w / 2, 1.06, 0.68, color === WHITE ? INK : "#ffffff", 800, "center")) })];
  items.push(...button(-2.1, 2.9, "再想想", hex("#cfd5e4"), 0, WHITE), ...button(1.75, 4, "接受", V[3].d, down, V[3].c));
  if (t > 0) for (const p of bits) {
    const s = sec(t) * 2.1, y = 1.2 + p.up * s * 0.62 - 7.5 * s * s * 0.62;
    if (y < 0.1) continue;
    const m = mul(move(1.75 + Math.cos(p.a) * p.v * s * 0.62, y, 1.3 + Math.sin(p.a) * p.v * s * 0.5), rx(p.spin * s * 2), ry(p.spin * s * 3));
    items.push(p.round ? sphere(m, p.s * 0.6, V[p.c].c) : slab(m, p.s * 1.5, p.s * 0.9, 0.07, 0.05, V[p.c].c, { bevel: 0.02 }));
  }
  items.push(ball(b, [[at, 1.75, 1.05, 1.75]], 0.46, { color: V[0].c, gravity: 16, enter: [2, 2, 0], exit: [1, 10, 0] }));
  const cam = orbit([0, 2.85, 0], whip(b, 4, 20, 14.6, 0.3) * punch(b, 1.5, 0.95), whip(b, 4, -48, 9, 0.4), whip(b, 4, 36, 14, 0.25));
  return { bg: V[3].b, wall: -6, cam, items, overlay: caption(cam, "它来提，你来定。", 0, 0.405, 0.115, b, 0.3, { align: "center" }) };
}

const TOOLS = [["笔记", 1], ["日历", 0], ["数据库", 2], ["表格", 3], ["研报", 4], ["网盘", 0]];
function mcp(b, late = b >= 4) {
  const items = [], ring = 4.1;
  const hop = (d) => { let y = 0; for (let w = 4; w < 8; w++) { const q = d + 2.6 - (b - w) * 9; y += b > w ? 0.8 * Math.exp(-q * q * 0.5) : 0; } return y; };
  const c = pop(b, 0, 2.2, 0.4), y0 = hop(0) * 0.6;
  items.push(slab(lay(0, 0.45 + y0, 0), 3 * c + 0.01, 3 * c + 0.01, 0.9, 0.85, WHITE, { bevel: 0.28, rough: 0.2, tex: mark(INK, 0.56), dish: -0.2 }));
  TOOLS.forEach(([text, voice], i) => {
    const t0 = 0.5 + i * 0.5, a = (i / 6) * Math.PI * 2 + 0.52, u = inOut((b - t0 + 0.6) / 0.6);
    if (u <= 0) return;
    const click = b > t0 ? Math.exp(-6 * (b - t0)) * Math.sin(18 * (b - t0)) : 0, dist = ring + (1 - u) * 13 - click * 0.35;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist, link = pop(b, t0, 3, 0.45), y = hop(ring) + (1 - u) * 4;
    if (link > 0.02) items.push(slab(mul(move((Math.cos(a) * dist) / 2, 0.24 + hop(ring / 2) * 0.8, (Math.sin(a) * dist) / 2), ry(-a), rx(-Math.PI / 2)), ring * Math.min(1, link), 0.5, 0.36, 0.25, V[voice].c, { bevel: 0.12 }));
    items.push(slab(mul(lay(x, 0.42 + y, z), rz((1 - u) * 2.5)), 2.35, 2.35, 0.84, 0.68, V[voice].c, { bevel: 0.25, rough: 0.2, dish: -0.2, tex: label(`tool${i}`, text, 2.35, 2.35, "#ffffff", text.length > 2 ? 0.62 : 0.8) }));
  });
  const x = b - 4;
  const cam = late ? orbit([-2.2, 1.2, 0], 19.6 * punch(b, 6, 0.96), whip(x, 4, 120, 20, 0.55), whip(x, 4, 14, 31, 0.35)) : orbit([0, 0.3, 0], whip(b, 4, 27, 21, 0.3), whip(b, 4, 40, 0, 0.3), whip(b, 4, 58, 74, 0.3), { roll: whip(b, 4, 0.7, -0.08, 0.35) });
  return { bg: late ? V[2].b : V[1].b, shadow: { at: [0, 0, 0], radius: 12 }, cam, items, overlay: late ? [...caption(cam, "接上", -0.8, 0.37, 0.105, b, 4.05), ...caption(cam, "你自己的工具。", -0.8, 0.235, 0.105, b, 4.3, { color: V[2].d })] : [] };
}

// ---------------------------------------------------------------- finale
const QUICK = [
  [quality, 6.1, [1.6, 2.8, 0], 9, 40, 20], [value, 5.05, [0, 2.4, 0], 14, -28, 12], [(b) => fieldShot(b), 3, [0, 0, 0], 12, 140, 30], [risk, 3.0, [0, 3, 0], 10, -60, 24],
  [approve, 1.52, [1.7, 1.4, 1], 9, 60, 26], [source, 5.0, [-1.2, 2.7, 1.6], 8.5, 44, 10], [rule, 4.5, [0.4, 2.8, 0], 11, 55, 28], [mcp, 5, [0, 0.4, 0], 17, 200, 52],
];
function montage(b) {
  const i = Math.min(7, Math.floor(b * 2)), x = b - i / 2;
  const [shot, start, target, dist, yaw, pitch] = QUICK[i];
  const f = shot(start + x);
  return { ...f, wall: undefined, cam: orbit(target, dist * (1.12 - 0.12 * out(x / 0.4)), yaw + (i % 2 ? -1 : 1) * (14 * out(x / 0.4) + 10 * x), pitch, { roll: i % 2 ? 0.07 : -0.07, aperture: 0.1 }), overlay: [] };
}
const CHORDS = [[0, 0], [0.75, 2], [1.5, 4], [2, 1], [2.5, 3]];
function jam(b) {
  const all = [0, 0.75, 1.5, 2, 2.5, 3];
  const downs = V.map((_, i) => Math.max(...CHORDS.filter(([, k]) => k === i).map(([t]) => hit(b, t, 0.05)), hit(b, 3, 0.1)));
  const leave = b > 3.12 ? (b - 3.12) : 0, ys = V.map((_, i) => 70 * leave * leave * (1 + i * 0.12));
  const items = row(downs, { ys });
  V.forEach((v, i) => {
    const mine = CHORDS.find(([, k]) => k === i)[0], x = (i - 2) * 2.9, top = keyTop(2.3) - 0.1;
    items.push(ball(b, [[mine, x, top, 0], ...all.filter((t) => t > mine && (t - mine) % 1 < 0.01 && t < 2.6).map((t) => [t, x, top, 0]), [3, x, top, 0]], 0.5, { color: [WHITE, V[2].c, V[1].c, WHITE, V[3].c][i], gravity: 16, exit: [0, 26, 0], enter: [0, 3, 0] }));
  });
  const a = b < 1.5 ? 0 : 1, x = b - a * 1.5;
  const cam = a ? orbit([0, 1.5, 0], 15.8, whip(x, 2.5, 74, -6, 0.3), whip(x, 2.5, 50, 20, 0.2)) : orbit([0, 1.2, 0], 15, whip(x, 1.5, -70, -36, 0.5), whip(x, 1.5, 6, 14, 0.4), { roll: 0.08, aperture: 0.12 });
  return { bg: a ? PINK : V[2].b, shadow: { at: [0, 0, 0], radius: 11 }, cam, items };
}
function logoShot(b) {
  const land = Math.max(0, Math.exp(-5 * b) * Math.cos(15 * b)), size = 2.6, beats = [1, 1.5, 2, 2.5, 3];
  const xs = [-4.42, -2.3, 0.02, 2.36, 4.66];
  const again = (i) => Math.max(0, Math.sin(Math.PI * clamp((b - 8 - i * 0.12) / 0.5))) * 0.5;
  const items = [slab(mul(move(0.35, 4.75, 0), rx(-0.1), rz(0.25 * land), scale((0.6 + 0.4 * pop(b, -0.25, 2.4, 0.36)) * (1 + land * 0.06))), 3, 3, 1, 0.82, WHITE, { bevel: 0.3, rough: 0.2, dish: -0.16, tex: mark(INK, 0.58) })];
  items.push(...inflated(move(0, 0, 0.6), "KANON", size, V.map((v) => v.c), { weight: 800, track: 0.09, depth: 0.4, bevel: 0.07, each: (i) => { const p = pop(b, beats[i] - 0.12, 2.8, 0.32); return { s: Math.max(0.001, Math.min(1, p * 1.7)), y: (1 - p) * 2.2 + again(i), sy: 1 + (p - 1) * 0.35 }; } }));
  items.push(ball(b, [...beats.map((t, i) => [t + 0.1, xs[i], size * 0.72, 0.6]), [4, 6.35, 0, 0.7], [4.6, 6.45, 0, 0.7], [4.95, 6.5, 0, 0.7], [5.15, 6.5, 0, 0.7]], 0.36, { color: V[0].c, gravity: 18, enter: [4, 4, 0], exit: [0, 0, 0] }));
  const cam = orbit([0.35, 1.72, 0], 20.4 - 1.2 * smooth(b / 11), whip(b, 14, -44, 0, 0.12), whip(b, 14, 24, 6, 0.1));
  const line = [...caption(cam, "研究，有自己的节奏。", 0, -0.29, 0.078, b, 4, { align: "center", weight: 700, stagger: 0.05 }), ...caption(cam, "kanon.hk", 0, -0.385, 0.044, b, 5.5, { align: "center", weight: 600, color: hex("#5b6074"), stagger: 0.04 })];
  if (b > 6.5) line.push(...caption(cam, "画面为演示数据，不构成投资建议。公司标志归各自权利人所有。", 0, -0.455, 0.019, b, 6.5, { align: "center", weight: 500, color: hex("#7d8298"), stagger: 0 }));
  return { bg: hex("#fdfdff"), shadow: { at: [0, 2, 0], radius: 10 }, cam, items, overlay: line };
}

const keys = (b) => macro(Math.min(3, Math.floor(b)), b % 1);
export const scenes = { drop, keys, type, field: fieldShot, top: topShot, macro: macroShot, pick, five, quality, risk, source, value, rule, agent, approve, mcp, montage, jam, logo: logoShot, end: (b) => logoShot(b + 14) };
// Every hard cut, so that motion blur never mixes two shots.
export const CUTS = [...SHOTS.map((s) => s.at), 5, 6, 7, 10, 12, 14, 33, 36, 41, 44, 49, 51, 57, 60, 65, 68, 84, ...[1, 2, 3, 4, 5, 6, 7].map((i) => 88 + i / 2), 93.5].sort((a, c) => a - c);
