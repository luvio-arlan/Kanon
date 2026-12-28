// Offline renderer: every frame averages many cheap renders, each with its own moment inside the
// shutter, lens position, light position and sky direction. That gives true motion blur, depth of
// field, soft shadows, ambient occlusion and antialiasing from one simple forward pass.
import { ADD_FS, DEPTH_FS, FS, QUAD_VS, RESOLVE_FS, VS } from "./shaders.js";
import { basis, halton, move, mul, norm, normalMatrix, ortho, perspective, viewOf } from "./math.js";

const MAP = 2048;
const ARC = 10, BEV = 7;

export function createEngine(canvas, W = 1920, H = 1080) {
  canvas.width = W; canvas.height = H;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("float targets unavailable");
  gl.getExtension("EXT_float_blend");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const main = program(VS, FS), depth = program(VS, DEPTH_FS), add = program(QUAD_VS, ADD_FS), resolve = program(QUAD_VS, RESOLVE_FS);

  // ---- the one slab mesh, and a unit quad for glyphs and floors
  const mesh = (corner, ring, index) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    [corner, ring].forEach((data, slot) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    return { vao, count: index.length };
  };
  const outline = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
    for (let i = 0; i <= ARC; i++) { const a = ((q + i / ARC) * Math.PI) / 2; outline.push([sx, sy, Math.cos(a), Math.sin(a)]); }
  });
  const rings = [];
  for (let j = 0; j <= BEV; j++) { const a = (Math.PI / 2) * (1 - j / BEV); rings.push([Math.cos(a), Math.sin(a), 1]); }
  for (let j = 0; j <= BEV; j++) { const a = (-Math.PI / 2) * (j / BEV); rings.push([Math.cos(a), Math.sin(a), -1]); }
  const corner = [], ring = [], index = [], n = outline.length;
  for (const r of rings) for (const o of outline) { corner.push(...o); ring.push(...r, 0); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); index.push(a, a + n, b, b, a + n, b + n); }
  const front = corner.length / 4;
  corner.push(0, 0, 0, 0); ring.push(0, 1, 1, 1);
  corner.push(0, 0, 0, 0); ring.push(0, -1, -1, 1);
  const last = (rings.length - 1) * n;
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; index.push(front, i, k, front + 1, last + k, last + i); }
  const slab = mesh(corner, ring, index);
  const quad = mesh([-1, -1, 0, 0, 1, -1, 0, 0, 1, 1, 0, 0, -1, 1, 0, 0], new Array(16).fill(0), [0, 1, 2, 0, 2, 3]);

  // ---- render targets
  const texture = (format, w, h, filter, compare) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  };
  const target = (color, depthTex) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    if (depthTex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    return f;
  };
  const keyMap = texture(gl.DEPTH_COMPONENT24, MAP, MAP, gl.LINEAR, true), domeMap = texture(gl.DEPTH_COMPONENT24, MAP, MAP, gl.LINEAR, true);
  const keyFbo = target(null, keyMap), domeFbo = target(null, domeMap);
  const colorTex = texture(gl.RGBA16F, W, H, gl.NEAREST), sumTex = texture(gl.RGBA32F, W, H, gl.NEAREST);
  const colorFbo = target(colorTex, texture(gl.DEPTH_COMPONENT24, W, H, gl.NEAREST)), sumFbo = target(sumTex);

  const upload = (source, format, old) => {
    const t = old ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (format === "sdf") { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, source.size, source.size, 0, gl.RED, gl.UNSIGNED_BYTE, source.data); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 12);
    return t;
  };

  const blank = upload(new ImageData(1, 1), "color");
  function draw(prog, items, jitter, shaded) {
    const { u } = prog;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blank);
    for (const it of items) {
      if (!shaded && (it.kind === 2 || it.noShadow)) continue;
      const kind = it.kind ?? 0;
      gl.uniform1i(u.uKind, kind);
      gl.uniformMatrix4fv(u.uM, false, it.m);
      if (u.uN) gl.uniformMatrix3fv(u.uN, false, normalMatrix(it.m));
      gl.uniform4fv(u.uSize, it.size ?? [1, 1, 1, 0]);
      gl.uniform1f(u.uBevel, it.bevel ?? 0);
      const layers = kind === 1 ? (it.layers ?? 1) : 1;
      gl.uniform1f(u.uLayers, layers); gl.uniform1f(u.uLayerJitter, jitter);
      gl.uniform1f(u.uSpread, it.spread ?? 1);
      if (it.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, it.tex); }
      if (shaded) {
        gl.uniform3fv(u.uColor, it.color ?? [1, 1, 1]);
        gl.uniform1f(u.uRough, it.rough ?? 0.35); gl.uniform1f(u.uCoat, it.coat ?? 1); gl.uniform1f(u.uDish, it.dish ?? 0);
        gl.uniform1f(u.uHasTex, it.tex && kind === 0 ? 1 : 0); gl.uniform1f(u.uGlow, it.glow ?? 0); gl.uniform1f(u.uIris, it.iris ?? 0); gl.uniform1f(u.uFade, it.fade ?? 1);
      }
      const g = kind === 0 ? slab : quad;
      gl.bindVertexArray(g.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, layers);
    }
  }
  const pass = (prog, fbo, size, vp) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, ...size); gl.useProgram(prog.p); if (vp) gl.uniformMatrix4fv(prog.u.uVP, false, vp); };

  function render(sceneAt, { samples = 24, shutter = 0.5 / 60, seed = 0 } = {}) {
    const sky = Array.from({ length: samples }, (_, i) => { const k = (i * 7) % samples, y = (k + 0.5) / samples, r = Math.sqrt(1 - y * y), a = k * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; });
    const skyFloor = sky.reduce((s, d) => s + d[1], 0) / samples, skyWall = sky.reduce((s, d) => s + Math.max(0, d[2]), 0) / samples;
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sumFbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < samples; i++) {
      const j = (b) => halton(i + 1, b);
      const f = sceneAt(((i + 0.5) / samples - 0.5) * shutter);
      const { cam, bg } = f;
      const c = f.shadow?.at ?? cam.target, radius = f.shadow?.radius ?? 9;
      const la = j(2) * 6.2832, lr = Math.sqrt(j(3)) * (f.softness ?? 0.13);
      const k0 = f.key ?? [-0.42, 1, 0.5];
      const key = norm([k0[0] + Math.cos(la) * lr, k0[1], k0[2] + Math.sin(la) * lr]), dome = sky[i];
      const lightVP = (d) => mul(ortho(radius, 1, 100), viewOf(basis([c[0] + d[0] * 50, c[1] + d[1] * 50, c[2] + d[2] * 50], c)));
      const keyVP = lightVP(key), domeVP = lightVP(dome);
      const planes = [];
      if (f.floor !== null) planes.push({ kind: 2, m: mul(move(0, f.floor ?? 0, 0), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]), domeNorm: skyFloor });
      if (f.wall !== undefined) planes.push({ kind: 2, m: move(0, 0, f.wall), domeNorm: skyWall });

      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      for (const [fbo, vp] of [[keyFbo, keyVP], [domeFbo, domeVP]]) { pass(depth, fbo, [MAP, MAP], vp); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1i(depth.u.uTex, 0); draw(depth, f.items, j(5), false); }
      gl.disable(gl.POLYGON_OFFSET_FILL);

      const b = basis(cam.eye, cam.target, cam.roll ?? 0), focus = cam.focus ?? b.dist, ap = cam.aperture ?? 0.05;
      const lens = Math.sqrt(j(7)) * ap, ang = j(11) * 6.2832, dx = Math.cos(ang) * lens, dy = Math.sin(ang) * lens;
      const proj = (shift) => {
        const p = perspective(cam.fov ?? 32, W / H);
        p[8] += ((j(13) - 0.5) * 2) / W - (shift ? (p[0] * dx) / focus : 0);
        p[9] += ((j(17) - 0.5) * 2) / H - (shift ? (p[5] * dy) / focus : 0);
        return p;
      };
      const eye = b.eye.map((v, q) => v + b.x[q] * dx + b.y[q] * dy);
      pass(main, colorFbo, [W, H], mul(proj(true), viewOf({ ...b, eye })));
      gl.clearColor(...bg.map((v) => v * 0.985), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const { u } = main;
      gl.uniformMatrix4fv(u.uKeyM, false, keyVP); gl.uniformMatrix4fv(u.uDomeM, false, domeVP);
      gl.uniform3fv(u.uKeyDir, key); gl.uniform3fv(u.uDomeDir, dome); gl.uniform3fv(u.uEye, eye); gl.uniform3fv(u.uBg, bg); gl.uniform3fv(u.uCentre, c); gl.uniform1f(u.uReach, radius * 0.95);
      gl.uniform3fv(u.uShade, f.shade ?? bg.map((v) => 0.06 + 0.5 * v * v));
      gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uKeyMap, 1); gl.uniform1i(u.uDomeMap, 2);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, keyMap); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, domeMap);
      for (const p of planes) { gl.uniform1f(u.uDomeNorm, p.domeNorm); draw(main, [p], 0, true); }
      draw(main, f.items, j(5), true);
      if (f.overlay?.length) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(u.uVP, false, mul(proj(false), viewOf(b))); draw(main, f.overlay, 0, true); }

      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      pass(add, sumFbo, [W, H]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colorTex);
      gl.uniform1i(add.u.uTex, 0); gl.uniform1f(add.u.uGain, 1 / samples); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    }
    gl.disable(gl.DEPTH_TEST);
    pass(resolve, null, [W, H]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sumTex);
    gl.uniform1i(resolve.u.uTex, 0); gl.uniform1f(resolve.u.uSeed, (seed % 97) * 1.7); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  }
  return { gl, upload, render };
}
