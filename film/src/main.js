import { COPY } from "./copy.js";
import { direct, VOICE } from "./direct.js";
import { imageTexture, markTexture, numbersTexture, program, target } from "./gl.js";
import { ease, perspective, ramp, rotation, viewMatrix } from "./math.js";
import { DURATION } from "./score-map.js";
import * as S from "./shaders.js";

const COUNT = 230000;
const canvas = document.getElementById("gl");
const W = Math.round(1920 * devicePixelRatio);
const H = Math.round(1080 * devicePixelRatio);
canvas.width = W;
canvas.height = H;
const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
gl.getExtension("EXT_color_buffer_float");
gl.getExtension("EXT_float_blend");
gl.getExtension("OES_texture_float_linear");

const prog = {
  particle: program(gl, S.PARTICLE_VS, S.PARTICLE_FS),
  string: program(gl, S.STRING_VS, S.STRING_FS),
  plane: program(gl, S.PLANE_VS, S.PLANE_FS),
  glyph: program(gl, S.GLYPH_VS, S.GLYPH_FS),
  sky: program(gl, S.FULL_VS, S.SKY_FS),
  copy: program(gl, S.FULL_VS, S.COPY_FS),
  down: program(gl, S.FULL_VS, S.DOWN_FS),
  up: program(gl, S.FULL_VS, S.UP_FS),
  grade: program(gl, S.FULL_VS, S.GRADE_FS),
};
gl.bindVertexArray(gl.createVertexArray());
const scene = target(gl, W, H, true);
const accum = target(gl, W, H);
const downs = [];
const ups = [];
for (let i = 1; i <= 7; i++) {
  downs.push(target(gl, Math.max(2, W >> i), Math.max(2, H >> i)));
  ups.push(target(gl, Math.max(2, W >> i), Math.max(2, H >> i)));
}

const full = (to) => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
  gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
const additive = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); };

let textures = {};
let mark;
let numbers;

function drawPlanes(s, view, proj) {
  const sorted = [...s.planes].sort((a, b) => a.at[2] - b.at[2]);
  for (const p of sorted) {
    const { right, up } = rotation(p.yaw, p.pitch, p.roll);
    const common = { uView: view, uProj: proj, uAt: p.at, uRight: right, uUp: up, uSize: p.size, uTint: p.tint, uAlpha: p.alpha, uFocus: s.cam.focus, uAperture: s.cam.aperture, uPx: H, uCrop: p.crop, uGlow: p.glow, uSheen: p.sheen, uExposure: p.exposure, uTex: textures[p.tex] };
    gl.depthMask(false);
    additive();
    prog.plane.use({ ...common, uPad: 1.7, uPass: 0 });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(p.alpha > 0.98);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    prog.plane.use({ ...common, uPad: 0.02, uPass: 1 });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.depthMask(false);
}

function drawScene(t) {
  const s = direct(t);
  const view = viewMatrix(s.cam.eye, s.cam.target, s.cam.roll);
  const proj = perspective(s.cam.fov, W / H);
  const world = { uTime: t, uModes: s.modes, uLit: s.lit, uGap: s.gap, uVoice: VOICE.flat(), uView: view, uProj: proj };
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
  gl.viewport(0, 0, W, H);
  gl.depthMask(true);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  prog.sky.use({ uTime: t, uTintA: s.tint, uTintB: [0.3, 0.36, 1], uSky: 1 });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  if (s.planes.length) drawPlanes(s, view, proj);
  additive();
  if (s.glyphs > 0) {
    prog.glyph.use({ ...world, uSpeed: 3 + 4 * s.chaos, uTex: numbers, uGain: s.glyphs });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 520);
  }
  if (s.strings > 0.001) {
    prog.string.use({ ...world, uRes: [W, H], uWidth: 0.034, uReach: s.reach, uGain: s.strings });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 1402, 5);
  }
  if (s.particles > 0) {
    prog.particle.use({ ...world, uFormA: s.form.a, uFormB: s.form.b, uMix: s.form.mix, uChaos: s.chaos, uIntensity: s.particles * (s.point && s.form.mix < 0.12 ? 0.016 + s.form.mix * 1.6 : 1), uFocus: s.cam.focus, uAperture: s.cam.aperture, uPx: H, uCount: COUNT, uDensity: 1, uZoom: 1.75, uSpark: s.spark, uMark: mark, uMarkAt: s.markAt });
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }
  return s;
}

function finish(s, frame) {
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  let src = accum;
  downs.forEach((d, i) => { prog.down.use({ uTex: src.tex, uFirst: i === 0 ? 1 : 0 }); full(d); src = d; });
  let top = downs.at(-1);
  for (let i = downs.length - 2; i >= 0; i--) { prog.up.use({ uTex: top.tex, uBase: downs[i].tex, uSpread: 1.02 }); full(ups[i]); top = ups[i]; }
  prog.grade.use({ uTex: accum.tex, uBloom: top.tex, uRes: [W, H], uBloomGain: s.bloom, uExposure: s.exposure, uAberration: s.aberration, uVignette: 0.62, uGrain: 0.04, uFrame: frame, uWell: s.well.at, uWellDepth: s.well.depth });
  full(null);
}

const layer = document.getElementById("type");
const lines = COPY.map((c) => {
  const el = document.createElement("div");
  el.className = `line ${c.cls}`;
  el.style.left = `${c.x}px`;
  el.style.top = `${c.y}px`;
  if (c.color) el.style.color = c.color;
  const chars = [...c.text].map((ch) => {
    const span = document.createElement("span");
    span.className = "ch";
    span.textContent = ch;
    el.append(span);
    return span;
  });
  layer.append(el);
  return { ...c, el, chars };
});

function drawType(t) {
  for (const { el, chars, from, to } of lines) {
    const live = t >= from && t < to + 0.02;
    el.style.display = live ? "block" : "none";
    if (!live) continue;
    const step = Math.min(0.045, 0.7 / chars.length);
    chars.forEach((ch, i) => {
      const a = ease.expo(ramp(from + i * step, from + i * step + 0.85, t));
      const z = ease.in(ramp(to - 0.32, to, t));
      ch.style.opacity = String(ease.sine(ramp(from + i * step, from + i * step + 0.45, t)) * (1 - z));
      ch.style.transform = `translateY(${(1 - a) * 0.42}em)`;
    });
  }
}

window.__seek = (t, { samples = 8, fps = 60, frame = Math.round(t * fps), shutter = 0.5 } = {}) => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, accum.fbo);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  for (let k = 0; k < samples; k++) {
    drawScene(Math.max(0, t + ((k + 0.5) / samples - 0.5) * (shutter / fps)));
    gl.disable(gl.DEPTH_TEST);
    additive();
    prog.copy.use({ uTex: scene.tex, uGain: 1 / samples });
    full(accum);
  }
  finish(direct(t), frame);
  drawType(t);
  gl.finish();
  const error = gl.getError();
  if (error) throw new Error(`WebGL error ${error} at ${t}`);
  return true;
};

const SHOTS = ["home-light", "home-dark", "step-1", "step-2", "step-3", "step-4", "step-5", "agent-dock", "agent-full", "mcp", "ledger", "matrix", "valuation-dark"];
window.__ready = (async () => {
  await Promise.all([..."Geist|Noto Serif SC|Noto Sans SC|Instrument Serif".split("|")].map((f) => document.fonts.load(`600 60px "${f}"`, "市场 KANON 12")));
  await document.fonts.ready;
  for (const name of SHOTS) textures[name] = await imageTexture(gl, `../shots/${name}.png`);
  mark = markTexture(gl);
  numbers = numbersTexture(gl);
  await window.__seek(0);
  return { duration: DURATION };
})();
