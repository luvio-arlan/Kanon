import { createSwarm, TALL } from "./swarm.js";

const $ = (id) => document.getElementById(id), root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 820px)");
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
root.classList.add("js");

// ---- sound: the film's marimba, only after a real press
const NOTES = [523.25, 587.33, 659.25, 783.99, 1046.5];
let audio;
function play(frequency, delay = 0) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  audio.resume();
  const at = audio.currentTime + delay;
  for (const [ratio, level, decay] of [[1, 0.2, 0.7], [3.93, 0.06, 0.14], [9.4, 0.016, 0.05]]) {
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.frequency.value = frequency * ratio;
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    tone.connect(gain).connect(audio.destination);
    tone.start(at); tone.stop(at + decay);
  }
}

// ---- headings: one span per character, so weight can travel through a line like a beat
const titles = [...document.querySelectorAll("h1, h2, .promise b")].map((title) => {
  title.setAttribute("aria-label", title.textContent.trim());
  if (title.tagName === "B") title.setAttribute("role", "text");
  const chars = [], walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const bits = document.createDocumentFragment();
    for (const part of node.textContent.match(/[A-Za-z]+\s?|\S/g) ?? []) {
      const span = document.createElement("span");
      span.className = "char"; span.ariaHidden = "true"; span.textContent = part;
      span.style.setProperty("--i", chars.length);
      if (part.endsWith(" ")) span.style.marginRight = "0.24em";
      chars.push(span); bits.append(span);
    }
    node.replaceWith(bits);
  }
  return { title, chars, live: false, weight: chars.map(() => 700) };
});
const inView = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => { titles.find((t) => t.title === target).live = isIntersecting; }));
titles.forEach(({ title }) => inView.observe(title));
const mouse = { x: -1e4, y: -1e4 };
function breathe(time) {
  for (const { chars, live, weight } of titles) {
    if (!live) continue;
    const boxes = chars.map((c) => c.getBoundingClientRect());
    chars.forEach((char, i) => {
      const box = boxes[i], near = Math.exp(-(((box.left + box.width / 2 - mouse.x) / 150) ** 2) - ((box.top + box.height / 2 - mouse.y) / 150) ** 2);
      const phase = ((((time * 5.2 - i) % 26) + 26) % 26) - 2, beat = Math.exp(-(phase * phase) / 3);
      const goal = clamp(620 - beat * 330 + near * 280, 250, 900);
      weight[i] += (goal - weight[i]) * 0.16;
      const next = String(Math.round(weight[i] / 8) * 8);
      if (char.style.fontWeight !== next) char.style.fontWeight = next;
    });
  }
}

// ---- the stage: background, and where each shape sits, as shares of the window
const TINTS = { logo: "#f3f4fa", frame: "#eceefb", moat: "#ffe3da", field: "#ffeec4", page: "#dbe9ff", bars: "#d3f5e6", metronome: "#e8ddff", orb: "#ffe0ee", net: "#d9ecff", strings: "#f3f4fa", word: "#f3f4fa" };
const POSES = {
  logo: { wide: [0.45, 0.2, 0.77], tall: [0.02, 0.34, 0.6], yaw: -0.42, pitch: 0.06, drift: 0.9 },
  frame: { wide: [0, 0, 1], tall: [0, 0, 1], yaw: 0, pitch: 0, drift: 0 },
  moat: { wide: [0.36, 0.12, 0.92], tall: [0, 0.42, 0.44], yaw: 0.2, pitch: 0.42, drift: 0.8 },
  field: { wide: [0, -0.4, 1.12], tall: [0, 0.4, 0.62], yaw: -0.25, pitch: 0.42, drift: 0.5 },
  page: { wide: [-0.42, 0, 1.02], tall: [0, 0.42, 0.56], yaw: 0.52, pitch: 0.1, drift: -0.75 },
  bars: { wide: [0.02, -0.06, 0.84], tall: [0.12, 0.6, 0.36], yaw: -0.55, pitch: 0.2, drift: 0.55 },
  metronome: { wide: [-0.44, -0.04, 1.02], tall: [0, 0.42, 0.56], yaw: 0.3, pitch: 0.08, drift: -0.6 },
  orb: { wide: [0.2, 0.14, 0.98], tall: [0, 0.54, 0.5], yaw: 0, pitch: 0, drift: 1.4 },
  net: { wide: [-0.47, 0, 0.8], tall: [-0.04, 0.42, 0.42], yaw: 0.1, pitch: 0.12, drift: -0.6 },
  strings: { wide: [0, -0.62, 1], tall: [0, -0.62, 1], yaw: 0, pitch: 0, drift: 0 },
  word: { wide: [0, 0.38, 1], tall: [0, 0.42, 1], yaw: 0, pitch: 0.06, drift: 0 },
};
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
const canvas = $("swarm"), acts = [...document.querySelectorAll("[data-shape]")], links = [...$("rail").children], tools = [...$("nodes").children], screen = $("screen");
for (const act of acts) act.words = [...act.querySelectorAll("h1 .line, h2, p, .actions, .contact, .panel, .promise b, .promise span:not(.char), .tools li")].filter((el) => !el.closest(".panel") || el.matches(".panel"));
let swarm = null, current = null;

function direct() {
  const middle = innerHeight * 0.55;
  const act = acts.find((a) => { const box = a.getBoundingClientRect(); return box.top <= middle && box.bottom > middle; }) ?? current ?? acts[0];
  const name = act.dataset.shape, box = act.getBoundingClientRect(), through = clamp((middle - box.top) / box.height) - 0.5;
  if (act !== current) {
    current?.classList.remove("now");
    act.classList.add("now", "seen");
    current = act;
    links.forEach((link, i) => link.classList.toggle("on", link.hash === `#${act.id}`));
    root.classList.toggle("stepping", links.some((link) => link.hash === `#${act.id}`));
    root.classList.toggle("top", act === acts[0]);
    document.body.style.setProperty("--back", TINTS[name]);
    swarm?.show(name);
  }
  if (!swarm) return;
  const half = swarm.env.half, tall = TALL / 2, { wide, tall: phone, yaw, pitch, drift } = POSES[name], [x, y, scale] = narrow.matches ? phone : wide;
  const fit = narrow.matches ? 1 : clamp(innerWidth / innerHeight / 1.6, 0.62, 1.06);
  Object.assign(swarm.pose, { x: x * half, y: y * tall, scale: name === "word" ? Math.min(1, (half * 1.72) / 8) : name === "frame" || name === "strings" ? 1 : Math.min(scale * fit, narrow.matches ? 9 : half * (name === "net" ? 0.2 : name === "moat" ? 0.24 : 9)), yaw: yaw + through * drift, pitch, back: rgb(TINTS[name]) });
  if (name === "strings" || name === "word") swarm.pose.y += ((box.bottom - innerHeight) / innerHeight) * TALL * -1 * (name === "word" ? 1 : 0);
  const view = screen.getBoundingClientRect(), unit = TALL / innerHeight;
  Object.assign(swarm.env.screen, { x: (view.left + view.width / 2 - innerWidth / 2) * unit, y: (innerHeight / 2 - view.top - view.height / 2) * unit, w: view.width * unit, h: view.height * unit });
  swarm.env.quiet = act.words.map((el) => { const b = el.getBoundingClientRect(), pad = 0.16; return [(b.left - innerWidth / 2) * unit - pad, (innerHeight / 2 - b.bottom) * unit - pad, (b.right - innerWidth / 2) * unit + pad, (innerHeight / 2 - b.top) * unit + pad]; });
  screen.style.setProperty("--open", calm.matches ? 1 : clamp(1.02 - Math.abs(view.top + view.height / 2 - innerHeight / 2) / innerHeight * 0.24, 0.8, 1));
  if (name === "net") swarm.nodes().forEach((node, i) => { const [px, py] = swarm.locate(node); tools[i].style.transform = `translate(${px}px, ${py + 40 * swarm.pose.scale}px) translateX(-50%)`; });
}

let begun = 0;
function loop(ms) {
  begun ||= ms;
  if (swarm) swarm.frame(ms, direct); else direct();
  if (!calm.matches) breathe((ms - begun) / 1000);
  requestAnimationFrame(loop);
}
try { swarm = createSwarm(canvas, { calm }); } catch (error) { console.warn(error); }
if (!swarm) root.classList.add("flat");
document.fonts.ready.then(() => requestAnimationFrame(loop));

addEventListener("pointermove", (event) => {
  mouse.x = event.clientX; mouse.y = event.clientY;
  if (swarm) Object.assign(swarm.pointer, { x: event.clientX / innerWidth, y: event.clientY / innerHeight, on: event.pointerType === "touch" ? 0.6 : 1 });
}, { passive: true });
document.addEventListener("pointerleave", () => { mouse.x = -1e4; if (swarm) swarm.pointer.on = 0; });
addEventListener("pointerdown", (event) => {
  if (!swarm || calm.matches || event.target.closest("a, button, input, .panel, video")) return;
  Object.assign(swarm.pointer, { x: event.clientX / innerWidth, y: event.clientY / innerHeight });
  swarm.strike(7, 1.9);
  play(NOTES[Math.floor((event.clientX / innerWidth) * 4.99)]);
});

// ---- the five voices
links.forEach((link, i) => link.addEventListener("click", () => play(NOTES[i])));
addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.target.closest("input, textarea")) return;
  links[Number(event.key) - 1]?.click();
});

// ---- buttons lean towards the pointer
if (matchMedia("(hover: hover)").matches && !calm.matches) for (const pill of document.querySelectorAll(".pill, .play")) {
  pill.addEventListener("pointermove", (event) => { const box = pill.getBoundingClientRect(); pill.style.translate = `${(event.clientX - box.left - box.width / 2) * 0.16}px ${(event.clientY - box.top - box.height / 2) * 0.24}px`; });
  pill.addEventListener("pointerleave", () => { pill.style.translate = ""; });
}

// ---- film
const film = $("launchFilm"), clock = $("filmClock");
const length = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
film.addEventListener("loadedmetadata", () => { clock.textContent = length(film.duration); });
$("playFilm").addEventListener("click", () => {
  screen.classList.add("on"); film.controls = true; film.focus();
  film.play().catch(() => { screen.classList.remove("on"); film.controls = false; });
});
film.addEventListener("ended", () => { screen.classList.remove("on"); film.controls = false; film.load(); });

// ---- the calculator lifts the columns behind it
const growth = $("growth"), multiple = $("multiple");
function compute() {
  for (const input of [growth, multiple]) input.style.setProperty("--at", `${(100 * (input.value - input.min)) / (input.max - input.min)}%`);
  const price = 5 * (1 + growth.value / 100) ** 3 * multiple.value;
  $("growthOut").textContent = `${growth.value}%`;
  $("multipleOut").textContent = `${multiple.value} 倍`;
  $("priceOut").textContent = `${price.toFixed(1)} 元`;
  if (swarm) swarm.env.value = price / 100;
}
$("calc").addEventListener("input", compute);
$("calc").addEventListener("submit", (event) => event.preventDefault());
compute();

// ---- the proposal: nothing changes until you accept
const proposal = $("proposal"), result = $("result");
$("accept").addEventListener("click", () => {
  proposal.classList.add("yes");
  result.textContent = "已写入档案，旧版本还留着。";
  [0, 2, 4].forEach((n, i) => play(NOTES[n], i * 0.07));
  if (swarm) swarm.env.pulse = 1.6;
});
$("later").addEventListener("click", () => {
  proposal.classList.remove("yes");
  result.textContent = "没有改动，这条建议先放着。";
  play(NOTES[1] / 2);
});
for (const [i, item] of [...document.querySelectorAll(".promise li")].entries()) item.addEventListener("pointerenter", () => { if (swarm && !calm.matches) swarm.env.pulse = 0.5; if (audio) play(NOTES[i] / 2); });
