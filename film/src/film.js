// The cut. Every shot names a shape, a colour and camera marks; every sound in CUES moves the picture.
import { createSwarm, TALL } from "../../marketing/swarm.js";
import { figures } from "./figures.js";
import { BEAT, CUES } from "./score-map.js";

const TINT = { snow: "#f3f4fa", coral: "#ffd3c6", amber: "#ffe5a3", blue: "#cbdfff", mint: "#bff0db", violet: "#dccbff", pink: "#ffcfe3", sky: "#c6e2ff" };
// [from beat, shape, tint, [[beat, x, y, scale, yaw, pitch], …]] — x and y in world units, angles in radians.
const SHOTS = [
  [0, "logo", "snow", [[0, 0, 0, 0.5, -1.5, 0.3], [0.6, 0, 0, 0.98, -0.45, 0.08], [2, 0, 0, 1.12, 0.62, -0.12], [2.75, 0, 0.1, 1.24, -0.75, 0.3], [3.25, 0, 0, 1.34, 0.35, 0.42], [3.5, 0, 0, 1.05, -0.2, 0]]],
  [4, "logo", "coral", [[4, 1.6, -2.6, 2.3, -0.55, 0.12]]],
  [5, "logo", "amber", [[5, -2.4, 2.3, 2.4, 0.6, -0.2]]],
  [6, "logo", "blue", [[6, 0.4, 0, 2.05, -0.95, 0.35]]],
  [7, "logo", "mint", [[7, 0, 0, 0.92, 0.3, 0.1]]],
  [7.8, "look", "blue", [[7.8, 0, 0, 0.98, -0.32, 0.12]]],
  [9.8, "company", "amber", [[9.8, 0, 0, 0.92, 0.26, -0.12]]],
  [11.8, "also", "pink", [[11.8, 0, 0, 1, -0.28, -0.16]]],
  [13.8, "light", "mint", [[13.8, 0, 0, 1, 0.26, 0.16]]],
  [15.8, "storm", "snow", [[15.8, 0, -0.75, 0.92, 0.4, 0.4], [18, 0, -0.85, 1.08, -0.5, 0.26], [20, 0, 0, 1.02, 0, 1.42], [22, 0, 0, 1.45, 1.1, 0.7], [23.2, 0, 0, 0.16, 2.4, 0.2]]],
  [23.7, "logo", "snow", [[23.7, 0, 0, 1.1, -0.4, 0.05], [25, 2.9, -2.9, 2.9, 0.42, 0.18], [26, 0, 0, 1.02, -0.3, -0.05]]],
  [27.8, "word", "snow", [[27.8, 0, 0.35, 0.98, -0.2, 0.08], [30, 0, 0.35, 1, 0.16, 0.12]]],
  [31.7, "moat", "coral", [[31.7, 2.2, 0.5, 0.86, 0.2, 0.44], [34, 2.2, 0.55, 0.98, 0.75, 0.24], [35, 2.2, 0.5, 0.88, 1.3, 0.62], [37, 2.2, 0.55, 0.94, 1.7, 0.34]]],
  [39.7, "field", "amber", [[39.7, 0, -1, 1.12, -0.3, 0.36], [42, 0, -0.95, 1.28, 0.24, 0.3], [44, 0, -0.8, 1.2, 0.55, 0.52], [46, 0, -1, 1.16, 0.12, 0.34]]],
  [47.7, "page", "blue", [[47.7, -2.15, 0, 1.02, 0.62, 0.1], [50, -2.3, -0.1, 1.2, 0.42, -0.06], [53, -2.15, 0, 1.08, -0.35, 0.12]]],
  [55.7, "bars", "mint", [[55.7, 2, -0.2, 0.9, -0.62, 0.2], [58, 2.05, -0.2, 0.92, -0.32, 0.16], [60, 2, -0.2, 0.9, -0.75, 0.3], [62, 2.05, -0.2, 0.93, -0.42, 0.14]]],
  [63.7, "metronome", "violet", [[63.7, -2.2, 0, 1.06, 0.36, 0.08], [66, -2.1, 0.1, 1.2, -0.42, 0.06], [68, -2.2, 0, 1.04, 0.5, 0.22], [70, -2.1, 0, 1.12, -0.18, 0.04]]],
  [71.7, "orb", "pink", [[71.7, 1.9, 0, 1.06, 0, 0.1], [74, 1.9, 0, 1.2, 1.1, -0.2]]],
  [75.7, "before", "pink", [[75.7, 0, 0.55, 0.92, -0.3, 0.1]]],
  [77.5, "after", "mint", [[77.5, 0, 0.55, 1.08, 0.26, -0.06]]],
  [79.7, "net", "sky", [[79.7, -2.2, 0.35, 0.78, 0.3, 0.2], [82, -2.2, 0.35, 0.83, -0.2, 0.05], [84, -2.2, 0.35, 0.8, 0.22, 0.2], [86, -2.2, 0.35, 0.83, -0.12, 0]]],
  [87.9, "moat", "coral", [[87.9, 0, 0, 1.1, 0.4, 0.5]]], [88.4, "field", "amber", [[88.4, 0, -0.2, 1.2, -0.4, 0.5]]], [88.9, "page", "blue", [[88.9, 0, 0, 1.12, 0.5, 0.1]]], [89.4, "bars", "mint", [[89.4, 0, 0, 1, -0.6, 0.3]]],
  [89.9, "metronome", "violet", [[89.9, 0, 0, 1.1, 0.4, 0.1]]], [90.4, "orb", "pink", [[90.4, 0, 0, 1.2, 1, 0]]], [90.9, "net", "sky", [[90.9, 0, 0, 1, 0.3, 0.1]]], [91.4, "storm", "snow", [[91.4, 0, 0, 0.8, 0.5, 0.5]]],
  [91.9, "logo", "coral", [[91.9, 0, 0, 1.06, -0.5, 0.1]]], [92.75, "logo", "blue", [[92.75, 0, 0, 1.12, 0.5, 0.1]]], [93.5, "logo", "violet", [[93.5, 0, 0, 1.18, -0.4, -0.2]]],
  [94, "logo", "amber", [[94, 0, 0, 1.24, 0.6, 0.25]]], [94.5, "logo", "mint", [[94.5, 0, 0, 1.3, -0.6, 0.2]]], [95, "logo", "snow", [[95, 0, 0, 1.06, 0, 0]]],
  [95.8, "word", "snow", [[95.8, 0, 0.62, 1.02, -0.22, 0.1], [100, 0, 0.72, 0.94, 0.1, 0.06]]],
];
// [from, to, class, lines] — every character is its own instrument.
const LINES = [
  [16, 19.6, "high", ["市场很吵。"]], [20, 23, "middle", ["先别急。"]],
  [32, 39.4, "left", ["生意好不好，", "一条一条过。"]], [40, 47.4, "top", ["哪里会错，", "先写下来。"]], [48, 55.4, "right", ["每个数字，", "都有出处。"]],
  [56, 63.4, "top", ["价格里，", "装了多少期待？"]], [64, 71.4, "right", ["规则先定好，", "心就不慌。"]],
  [72, 75.5, "left", ["Agent 来提，"]], [76, 79.4, "bottom", ["你来定。"]], [80, 87.6, "right", ["接上", "你自己的工具。"]],
  [100, 108, "slogan", ["研究，有自己的节奏。"]], [104, 108, "address", ["kanon.hk"]],
];
const CAPTIONS = [[29, "看生意"], [29.5, "想风险"], [30, "查原文"], [30.5, "算价格"], [31, "定规则"]];
const TOOLS = ["研报", "表格", "数据库", "日历", "笔记", "网盘"];

const clamp = (v) => Math.min(1, Math.max(0, v)), out = (u) => 1 - (1 - clamp(u)) ** 4;
const spring = (u) => (u <= 0 ? 0 : 1 - Math.exp(-6.5 * u) * Math.cos(9 * u));
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);

function camera(marks, b) {
  let pose = null;
  for (const [at, ...to] of marks) {
    if (b < at) break;
    const age = b - at, moved = [to[0], to[1], to[2] * (1 + age * 0.008), to[3] + age * 0.05, to[4]];
    pose = pose ? pose.map((v, i) => v + (moved[i] - v) * out(age / 0.85)) : moved;
  }
  return pose ?? marks[0].slice(1);
}
const kick = (b) => CUES.reduce((sum, [at, kind]) => { const age = (b - at) * BEAT, amp = { press: 1, land: 1.4, bounce: 0.6, pop: 0.45, switch: 0.6, snap: 0.6, flip: 0.5, swipe: 0.4 }[kind]; return amp && age >= 0 && age < 0.6 ? sum - amp * Math.exp(-age * 8) * Math.sin(age * 24) : sum; }, 0);
const last = (b, kind) => CUES.findLast(([at, k]) => k === kind && at <= b);

async function start() {
  const stage = document.getElementById("stage"), hidden = document.getElementById("swarm"), words = document.getElementById("words"), g = stage.getContext("2d");
  const all = LINES.flatMap(([, , , lines]) => lines).join("") + CAPTIONS.map(([, c]) => c).join("") + TOOLS.join("") + "看懂一家公司也可以很轻快KANON0123456789%";
  await Promise.all(['800 90px "Geist"', '900 90px "Geist"', '900 90px "Noto Sans SC"', '600 90px "Noto Sans SC"', '300 90px "Noto Serif SC"', '900 90px "Noto Serif SC"'].map((font) => document.fonts.load(font, all)));
  const swarm = createSwarm(hidden, { count: 32000, eager: 4.4, sharpness: 2, extra: figures, firm: ["logo", "field", "page", "moat", "orb", "net", "metronome"] }), { env, pose } = swarm;
  const lines = LINES.map(([from, to, place, rows]) => {
    const box = document.createElement("div"), chars = [];
    box.className = `line ${place}`;
    for (const row of rows) { const p = document.createElement("p"); for (const c of row.match(/[A-Za-z.]+|\s|./gu)) { const s = document.createElement("span"); s.textContent = c; if (c === " ") s.className = "gap"; p.append(s); chars.push(s); } box.append(p); }
    words.append(box);
    return { from, to, box, chars };
  });
  const tag = (text, name) => { const el = document.createElement("b"); el.className = name; el.textContent = text; words.append(el); return el; };
  const captions = CAPTIONS.map(([, text]) => tag(text, "caption")), tools = TOOLS.map((text) => tag(text, "tool"));
  const fine = tag("画面中的数字与文件均为演示，不构成投资建议。", "fine");
  const back = rgb(TINT.snow);

  function direct(b) {
    const shot = SHOTS.findLast(([at]) => b >= at), [from, shape, tint, marks] = shot, k = kick(b);
    if (swarm.show(shape) && b > 87) swarm.hurry(0.62);
    const [x, y, scale, yaw, pitch] = camera(marks, b), goal = rgb(TINT[tint]), blend = out((b - from) / 0.7);
    const before = rgb(TINT[SHOTS[Math.max(0, SHOTS.indexOf(shot) - 1)][2]]);
    goal.forEach((v, i) => { back[i] = before[i] + (v - before[i]) * blend; });
    Object.assign(pose, { x, y: y + k * 0.05, scale: scale * (1 + k * 0.055), yaw: yaw + k * 0.03, pitch, back });
    const press = last(b, "press"), spark = last(b, "sparkle"), ripple = last(b, "ripple");
    env.solo = shape === "logo" && press && b - press[0] < 1.6 && b >= 4 ? { voice: press[2], level: b < 8 || b > 91 ? 1 : Math.exp(-(b - press[0]) * 1.1) } : null;
    env.pulse = Math.max(ripple ? Math.exp(-(b - ripple[0]) * 2.6) * 0.5 : 0, spark ? Math.exp(-(b - spark[0]) * 2.2) : 0);
    const pops = { look: [8, 8.25], company: [10, 10.25, 10.5, 10.75], also: [12, 12.25, 12.5], light: [14, 14.25, 14.5] }[shape];
    env.risen = pops ? pops.filter((at) => b >= at - 0.22).length : shape === "word" && b < 32 ? CAPTIONS.filter(([at]) => b >= at - 0.25).length : undefined;
    env.hop = shape === "word" || pops ? Array.from({ length: 5 }, (_, i) => CUES.filter(([, kind, v]) => kind === "bounce" && v === i).reduce((h, [at]) => { const u = (b - at) / 0.8; return b > 96 && u > 0 && u < 1 ? h + Math.sin(u * Math.PI) * 0.75 : h; }, 0)) : null;
    env.swing = Math.cos(b * Math.PI);
    env.arrive = b < 87.5 ? [80.5, 81, 81.5, 82, 82.5, 83].map((at) => out((b - at + 0.2) / 0.7)) : null;
    const levels = [1.5, 2, 1.3, 1.7, 2.2, 1.6, 2.1], step = Math.min(6, Math.max(0, Math.floor(b - 57)));
    env.value = b < 58 ? 1.5 : levels[step - 1] + (levels[step] - levels[step - 1]) * spring((b - 57 - step) * 1.1);
  }
  function write(b) {
    for (const { from, to, box, chars } of lines) {
      const on = b > from - 0.1 && b < to + 0.5;
      box.style.display = on ? "" : "none";
      if (!on) continue;
      chars.forEach((c, i) => {
        const enter = spring((b - from - i * 0.085) * 0.85), leave = out((b - to - i * 0.02) / 0.35), wave = Math.exp(-(((((b * 2.2 - i * 0.55) % 8) + 8) % 8) ** 2) / 1.2);
        c.style.transform = `translateY(${(1 - enter) * 0.9 - leave * 0.6}em) rotate(${(1 - enter) * 9}deg)`;
        c.style.opacity = clamp(enter * 2.4) * (1 - leave);
        c.style.fontWeight = Math.round(700 + wave * 200 - (1 - clamp(enter)) * 400);
      });
    }
    const unit = 1080 / TALL;
    captions.forEach((el, i) => { const [at] = CAPTIONS[i], s = b > 31.72 ? 0 : spring((b - at) * 0.9); el.style.display = s > 0.01 ? "" : "none"; el.style.transform = `translate(-50%, 0) scale(${s})`; const [x, y] = swarm.locate([swarm.letters[i], -1.28, 0]); el.style.left = `${x}px`; el.style.top = `${y}px`; });
    const net = b > 79.7 && b < 87.7;
    if (net) swarm.balls().forEach(({ x, y, radius, loose }, i) => {
      const snap = [80.5, 81, 81.5, 82, 82.5, 83][i], s = spring((b - snap - 0.35) * 0.9), { style } = tools[i];
      style.fontSize = `${Math.round(radius * 0.44)}px`; style.opacity = clamp(1.25 - loose * 2.4) * (1 - out((b - 87.4) / 0.25));
      style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
    });
    tools.forEach((el) => { el.style.display = net ? "" : "none"; });
    fine.style.opacity = out((b - 104.5) / 1);
    env.quiet = [...lines.map(({ box }) => box), ...captions, ...tools].filter((el) => el.style.display === "").map((el) => { const r = el.getBoundingClientRect(); return [(r.left - 960) / unit - 0.2, (540 - r.bottom) / unit - 0.2, (r.right - 960) / unit + 0.2, (540 - r.top) / unit + 0.2]; });
  }

  const STEPS = 4, PARTS = 3, FPS = 60;
  let done = -1;
  // Frames depend on the ones before them, so a seek plays the springs forward without drawing.
  window.__seek = (frame, draw = true) => {
    while (done < frame) {
      done++;
      const show = draw && done === frame;
      let drawn = 0;
      for (let s = 0; s < STEPS; s++) {
        const b = (done / FPS + (s - STEPS + 1) / STEPS / FPS) / BEAT + 1e-6;
        direct(Math.max(0, b));
        // The shutter stays open for the second half of the frame.
        swarm.advance(1 / FPS / STEPS, show && s >= STEPS / 2 ? PARTS * 2 : 0, () => { g.globalAlpha = 1 / ++drawn; g.drawImage(hidden, 0, 0, 1920, 1080); });
      }
      if (show || done % 6 === 0) write(done / FPS / BEAT);
    }
  };
  window.__swarm = swarm;
  return true;
}
window.__ready = start();
