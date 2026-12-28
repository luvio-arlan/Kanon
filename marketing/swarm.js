// A few thousand glossy beads on springs, drawn as lit spheres over a soft shadow.
import { makeShapes } from "./shapes.js";

const VERTEX = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 c; layout(location=2) in vec2 r;
uniform vec4 frame; uniform vec4 turn; uniform vec4 view; uniform float shade;
out vec3 colour; out float deep; out float px; out float form;
void main() {
  vec3 p = a;
  p = vec3(p.x*turn.y + p.z*turn.x, p.y, p.z*turn.y - p.x*turn.x);
  p = vec3(p.x, p.y*turn.w - p.z*turn.z, p.y*turn.z + p.z*turn.w);
  deep = p.z;
  p = p*frame.w + frame.xyz;
  if (shade > .5) p = vec3(p.x + (p.z+2.)*.12 + .1, p.y - .32 - (p.z+2.)*.16, -2.);
  float w = 10. - p.z;
  float back = step(r.y, 0.);
  gl_Position = vec4(p.x*view.x/view.y, p.y*view.x, (back > .5 ? .96 - p.z*.004 : -p.z/9.)*w, w);
  form = abs(r.y); deep = mix(deep, -.2, back);
  px = r.x*frame.w*view.x/w*view.z*(shade > .5 ? 1.7 : 1.);
  gl_PointSize = max(px, 1.);
  if (px < .6) gl_Position = vec4(2., 2., 2., 1.);
  colour = c;
}`;
const BEAD = `#version 300 es
precision highp float; in vec3 colour; in float deep; in float px; in float form; uniform vec3 back; out vec4 o;
void main() {
  vec2 q = gl_PointCoord*2.-1.; q.y = -q.y; float d = dot(q,q);
  float edge = 1. - smoothstep(1. - 3./max(px,3.), 1., sqrt(d));
  if (edge <= .01) discard;
  vec3 n = vec3(q, sqrt(max(0., 1.-d)));
  vec3 L = normalize(vec3(-.42,.78,.56)), H = normalize(L + vec3(0,0,1));
  float lit = max(0., dot(n,L)*.62 + .38), sky = n.y*.5+.5, rim = pow(1.-n.z, 3.);
  vec3 base = colour*colour;
  vec3 light = base*(lit*1.02 + .16 + sky*.22) + base*back*back*(1.-sky)*.3;
  light += pow(max(0., dot(n,H)), 70.)*.95*smoothstep(1.,14.,px) + smoothstep(.5,.95,dot(n,H))*.06 + rim*back*back*.32;
  light *= mix(.5, 1., smoothstep(-1.5, .5, deep))*form;
  o = vec4(sqrt(light), edge);
}`;
const DISC = `#version 300 es
precision mediump float; in float px; out vec4 o; in vec3 colour; in float deep;
void main() { vec2 q = gl_PointCoord*2.-1.; float s = smoothstep(1., .2, dot(q,q))*min(px,1.)*.6; o = vec4(mix(vec3(.2,.2,.42), colour*.5, .45)*s, s); }`;
const QUAD = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2.; gl_Position = vec4(uv*2.-1., 0, 1); }`;
const BLUR = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; uniform sampler2D t; uniform vec2 step_; out vec4 o;
void main() { o = vec4(0); float n = 0.; for (int i=-6;i<=6;i++) { float w = exp(-float(i*i)/14.); o += texture(t, uv+step_*float(i))*w; n += w; } o /= n; }`;
const GROUND = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; uniform sampler2D t; uniform vec3 back; uniform vec2 size; uniform vec2 glow; out vec4 o;
void main() {
  vec2 d = (uv-glow)*vec2(size.x/size.y,1.);
  vec3 c = mix(back*vec3(.955,.96,.985), min(vec3(1), back+.035), exp(-dot(d,d)*2.2));
  vec4 s = texture(t, uv); c = mix(c, c*(s.rgb/max(s.a,.001)*.75+.12), s.a*.42);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453); o = vec4(c + (n-.5)/160., 1);
}`;

const STEP = 1 / 60, ZOOM = 1 / Math.tan((15 * Math.PI) / 180);
export const TALL = 20 / ZOOM; // world units from top to bottom of the window

// The film passes `count` for more beads and `eager` for faster springs; the page lets the device decide.
export function createSwarm(canvas, { calm = { matches: false }, count, eager = 1, sharpness, extra, firm = [] } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const deepColour = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const N = count ?? (innerWidth < 760 ? 5200 : 11500), shapes = Object.assign(makeShapes(N), extra?.(N));
  for (const name of firm) Object.assign(shapes[name], { rigid: 1, hold: 420 });
  const compile = (vertex, fragment) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return { program, at: new Proxy({}, { get: (memo, name) => (memo[name] ??= gl.getUniformLocation(program, name)) }) };
  };
  const bead = compile(VERTEX, BEAD), disc = compile(VERTEX, DISC), blur = compile(QUAD, BLUR), ground = compile(QUAD, GROUND);

  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), T = new Float32Array(N * 3), C = new Float32Array(N * 3), G = new Float32Array(N * 3), Q = new Float32Array(N * 3), H = new Float32Array(N * 3), S = new Float32Array(N), K = new Float32Array(N), F = new Float32Array(N).fill(1), data = new Float32Array(N * 8);
  const order = new Uint16Array(N), slot = new Uint8Array(N), shelf = new Uint16Array(258);
  let seed = 11, sorted = 0, shown = 1;
  const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < N; i++) {
    const a = chance() * 6.283, far = 4 + chance() * 7;
    P[i * 3] = Math.cos(a) * far; P[i * 3 + 1] = Math.sin(a) * far; P[i * 3 + 2] = chance() * 8 - 5;
    K[i] = (26 + chance() * 26) * eager;
  }
  C.set(shapes.logo.c);
  const buffer = gl.createBuffer(), beads = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(beads); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [[3, 0], [3, 12], [2, 24]].forEach(([size, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, offset); });
  const soft = [0, 1].map(() => ({ texture: gl.createTexture(), target: gl.createFramebuffer() }));

  let width = 0, height = 0, sw = 0, sh = 0, sharp = sharpness ?? Math.min(devicePixelRatio || 1, 2);
  function resize() {
    const w = Math.round(canvas.clientWidth * sharp), h = Math.round(canvas.clientHeight * sharp);
    if (w === width && h === height) return;
    canvas.width = width = w; canvas.height = height = h;
    sw = Math.max(1, Math.round(canvas.clientWidth / 4)); sh = Math.max(1, Math.round(canvas.clientHeight / 4));
    for (const { texture, target } of soft) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, deepColour ? gl.RGBA16F : gl.RGBA8, sw, sh, 0, gl.RGBA, deepColour ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    }
  }

  // Where the group sits, eased towards the pose the page asks for.
  const now = { x: 0, y: 0, scale: 1, yaw: -0.5, pitch: 0, back: [0.953, 0.957, 0.98] }, pose = { ...now };
  const pointer = { x: 0, y: 0, on: 0, vx: 0, vy: 0 }, env = { T, half: 4, value: 1.9, pulse: 0, screen: { x: 0, y: 0, w: 4, h: 2.3 }, quiet: [] };
  // Puts a bead straight at its target, unseen, so a string can feed it in again at the start.
  env.reset = (i) => { for (let j = i * 3; j < i * 3 + 3; j++) { P[j] = Q[j] = T[j]; V[j] = 0; } S[i] = 0; };
  let shape = shapes.logo, hung = null, clock = 0, last = 0, sin = [0, 0], cos = [1, 1];

  // Screen point → a ray in the group's own space.
  function ray() {
    const px = ((pointer.x * 2 - 1) * TALL * canvas.clientWidth) / canvas.clientHeight / 2, py = ((1 - pointer.y * 2) * TALL) / 2;
    const into = ([x, y, z]) => { const y1 = y * cos[1] + z * sin[1], z1 = z * cos[1] - y * sin[1]; return [x * cos[0] - z1 * sin[0], y1, z1 * cos[0] + x * sin[0]]; };
    const o = into([(px - now.x) / now.scale, (py - now.y) / now.scale, 0]), d = into([px, py, -10]), l = Math.hypot(...d);
    return { o, d: d.map((v) => v / l) };
  }
  function strike(force, reach) {
    const { o, d } = ray();
    for (let i = 0; i < N; i++) {
      const j = i * 3, x = P[j] - o[0], y = P[j + 1] - o[1], z = P[j + 2] - o[2], along = x * d[0] + y * d[1] + z * d[2];
      const ex = x - d[0] * along, ey = y - d[1] * along, ez = z - d[2] * along, r = Math.hypot(ex, ey, ez) + 0.02;
      if (r > reach) continue;
      const f = (force * (1 - r / reach) * (0.5 + chance())) / r;
      V[j] += ex * f; V[j + 1] += ey * f; V[j + 2] += ez * f + chance() * force * 0.6 * (1 - r / reach);
    }
  }
  // Drifting beads fade out where the page has words.
  function hushed(j) {
    const x1 = P[j] * cos[0] + P[j + 2] * sin[0], z1 = P[j + 2] * cos[0] - P[j] * sin[0], y1 = P[j + 1] * cos[1] - z1 * sin[1], near = 10 / (10 - (P[j + 1] * sin[1] + z1 * cos[1]) * now.scale);
    const x = (x1 * now.scale + now.x) * near, y = (y1 * now.scale + now.y) * near;
    if (shape === shapes.net && Math.abs(x - now.x) < 2.75 * now.scale && Math.abs(y - now.y) < 2.35 * now.scale) return true;
    return env.quiet.some(([left, bottom, right, top]) => x > left && x < right && y > bottom && y < top);
  }
  function aim(colours) {
    if (shape.live) shape.live(T, clock, shape, env); else T.set(shape.p);
    // Drifters hang in the room, behind the shape, and never turn with it: the group's turn is undone before the springs see it.
    for (let i = 0; i < N; i++) if (shape.tag[i] < 0) {
      const j = i * 3, x = (shape.p[j] - now.x * 0.7) / now.scale, y = (shape.p[j + 1] + Math.sin(clock * 0.5 + i) * 0.14 - now.y * 0.7) / now.scale, z = shape.p[j + 2] / Math.min(1, now.scale), z1 = z * cos[1] - y * sin[1];
      T[j] = x * cos[0] - z1 * sin[0]; T[j + 1] = y * cos[1] + z * sin[1]; T[j + 2] = z1 * cos[0] + x * sin[0];
      for (let k = j; k < j + 3; k++) { if (hung === shape) P[k] += T[k] - H[k]; H[k] = T[k]; }
    }
    hung = shape;
    if (shape.paint) shape.paint(colours, clock, shape, env); else colours.set(shape.c);
  }
  function move(dt) {
    aim(G);
    const { o, d } = ray(), reach = 0.62 / now.scale, push = pointer.on * 46, tint = 1 - Math.exp(-dt * 7 * eager), grow = 1 - Math.exp(-dt * 5 * eager), loose = Math.exp(-dt * 6.6 * Math.sqrt(eager)), stiff = Math.exp(-dt * 26);
    for (let i = 0; i < N; i++) {
      const j = i * 3, dx = T[j] - P[j], dy = T[j + 1] - P[j + 1], dz = T[j + 2] - P[j + 2], held = shape.rigid && shape.tag[i] >= shape.rigid && dx * dx + dy * dy + dz * dz < (shape.grip ?? 0.5), k = (held ? shape.hold : K[i]) * dt, drag = held ? stiff : loose, spin = Math.min(9, dx * dx + dy * dy + dz * dz) * 0.9 * dt;
      V[j] = (V[j] + dx * k - dy * spin) * drag; V[j + 1] = (V[j + 1] + dy * k + dx * spin) * drag; V[j + 2] = (V[j + 2] + dz * k + (dx + dy) * spin * 0.5) * drag;
      if (push > 0.5) {
        const x = P[j] - o[0], y = P[j + 1] - o[1], z = P[j + 2] - o[2], along = x * d[0] + y * d[1] + z * d[2], ex = x - d[0] * along, ey = y - d[1] * along, ez = z - d[2] * along, r2 = ex * ex + ey * ey + ez * ez;
        if (r2 < reach * reach) { const r = Math.sqrt(r2) + 0.01, f = ((1 - r / reach) * push * dt) / r; V[j] += ex * f; V[j + 1] += ey * f; V[j + 2] += ez * f + f * r * 0.7; }
      }
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      C[j] += (G[j] - C[j]) * tint; C[j + 1] += (G[j + 1] - C[j + 1]) * tint; C[j + 2] += (G[j + 2] - C[j + 2]) * tint;
      F[i] += (shape.form[i] - F[i]) * tint;
      S[i] += (shape.s[i] * (shape.tag[i] < 0 && hushed(j) ? 0 : 1) - S[i]) * grow;
    }
  }
  // Front to back, so the graphics card can skip the beads that others cover.
  function sort() {
    const a = -sin[0] * cos[1], b = sin[1], c = cos[0] * cos[1];
    shelf.fill(0);
    for (let i = 0; i < N; i++) { const j = i * 3, at = Math.min(255, Math.max(0, Math.round(128 - (P[j] * a + P[j + 1] * b + P[j + 2] * c) * 26))); slot[i] = at; shelf[at + 1]++; }
    for (let n = 0; n < 256; n++) shelf[n + 1] += shelf[n];
    for (let i = 0; i < N; i++) order[shelf[slot[i]]++] = i;
  }
  // `part` places the beads between the last step (0) and this one (1).
  function draw(part = 1) {
    const was = 1 - part;
    shown = part;
    if (sorted++ % 10 === 0) sort();
    for (let n = 0, k = 0; n < N; n++) { const i = order[n], j = i * 3; data[k++] = P[j] * part + Q[j] * was; data[k++] = P[j + 1] * part + Q[j + 1] * was; data[k++] = P[j + 2] * part + Q[j + 2] * was; data[k++] = C[j]; data[k++] = C[j + 1]; data[k++] = C[j + 2]; data[k++] = S[i]; data[k++] = shape.tag[i] < 0 ? -F[i] : F[i]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    const points = ({ program, at }, tall, shade) => {
      gl.useProgram(program); gl.bindVertexArray(beads);
      gl.uniform4f(at.frame, now.x, now.y, 0, now.scale); gl.uniform4f(at.turn, sin[0], cos[0], sin[1], cos[1]); gl.uniform4f(at.view, ZOOM, width / height, tall, 0); gl.uniform1f(at.shade, shade); gl.uniform3fv(at.back, now.back);
      gl.drawArrays(gl.POINTS, 0, N);
    };
    const quad = (texture) => { gl.bindVertexArray(empty); gl.bindTexture(gl.TEXTURE_2D, texture); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft[0].target); gl.viewport(0, 0, sw, sh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    points(disc, sh, 1);
    gl.disable(gl.BLEND); gl.useProgram(blur.program);
    for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1], [0, 1, 1.9, 0], [1, 0, 0, 1.9], [0, 1, 1.2, 0], [1, 0, 0, 1.2]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, soft[to].target); gl.uniform2f(blur.at.step_, x / sw, y / sh); quad(soft[from].texture); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(ground.program); gl.uniform3fv(ground.at.back, now.back); gl.uniform2f(ground.at.size, width, height); gl.uniform2f(ground.at.glow, 0.5 + now.x / TALL / (width / height), 0.55 + now.y / TALL);
    quad(soft[0].texture);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    points(bead, height, 0);
  }

  let slow = 0, debt = 0;
  function face(yaw, pitch) { sin = [Math.sin(yaw), Math.sin(pitch)]; cos = [Math.cos(yaw), Math.cos(pitch)]; }
  // Closes part of the distance at once, for cuts that leave no time to gather.
  function hurry(share) { aim(G); for (let j = 0; j < N * 3; j++) { P[j] += (T[j] - P[j]) * share; V[j] *= 1 - share; } }
  // One hand-directed step for the film: the pose is taken as given. `parts` draws that many moments within the step.
  function advance(dt, parts = 0, onDraw) {
    const from = { ...now }, cut = Math.hypot(pose.x - now.x, pose.y - now.y, pose.yaw - now.yaw, pose.pitch - now.pitch, (pose.scale - now.scale) * 2) > 0.25;
    env.half = (TALL * canvas.clientWidth) / canvas.clientHeight / 2;
    Object.assign(now, pose); face(pose.yaw, pose.pitch);
    clock += dt; Q.set(P);
    if (cut) { aim(G); Q.set(P); }
    move(dt);
    if (!parts) return;
    resize();
    for (let part = 1; part <= parts; part++) {
      const u = part / parts;
      if (!cut) { for (const key of ["x", "y", "scale", "yaw", "pitch"]) now[key] = from[key] + (pose[key] - from[key]) * u; face(now.yaw, now.pitch); }
      draw(u); onDraw();
    }
  }
  function frame(ms, onFrame) {
    const dt = Math.min(0.034, (ms - last) / 1000 || 0.016);
    slow = ms - last > 24 && ms - last < 200 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && sharp > 1) { sharp = Math.max(1, sharp - 0.5); slow = 0; }
    last = ms;
    resize();
    env.half = (TALL * width) / height / 2;
    onFrame?.(dt);
    const ease = calm.matches ? 1 : 1 - Math.exp(-dt * 4.6);
    for (const key of ["x", "y", "scale", "yaw", "pitch"]) now[key] += (pose[key] - now[key]) * ease;
    for (let i = 0; i < 3; i++) now.back[i] += (pose.back[i] - now.back[i]) * ease;
    const lean = calm.matches ? 0 : 1, yaw = now.yaw + lean * ((pointer.x - 0.5) * 0.34 + Math.sin(clock * 0.45) * 0.08), pitch = now.pitch + lean * (pointer.y - 0.5) * 0.2;
    face(yaw, pitch);
    env.pulse *= Math.exp(-dt * 2.6);
    if (calm.matches) { clock = 2.9; aim(C); P.set(T); for (let i = 0; i < N; i++) S[i] = shape.tag[i] < 0 && hushed(i * 3) ? 0 : shape.s[i]; F.set(shape.form); Q.set(P); draw(); return; }
    // The springs run at 60 steps a second whatever the screen does; frames in between are blended.
    for (debt += dt; debt >= STEP; debt -= STEP) { Q.set(P); clock += STEP; move(STEP); }
    draw(debt / STEP);
  }
  // Page position of a point in the group's space.
  function locate([x, y, z]) {
    const x1 = x * cos[0] + z * sin[0], z1 = z * cos[0] - x * sin[0], y2 = y * cos[1] - z1 * sin[1], z2 = y * sin[1] + z1 * cos[1], w = 10 - z2 * now.scale;
    const cx = ((x1 * now.scale + now.x) * ZOOM) / w, cy = ((y2 * now.scale + now.y) * ZOOM) / w;
    return [canvas.clientWidth / 2 + (cx * canvas.clientHeight) / 2, canvas.clientHeight * (0.5 - cy / 2), w];
  }
  // Where the tool balls really are on screen, how big, and how well gathered.
  function balls() {
    const { net } = shapes, was = 1 - shown;
    return net.balls.map((list) => {
      let x = 0, y = 0, z = 0, off = 0, lean = 0;
      for (const i of list) { const j = i * 3; x += P[j] * shown + Q[j] * was; y += P[j + 1] * shown + Q[j + 1] * was; z += P[j + 2] * shown + Q[j + 2] * was; off += Math.hypot(T[j] - P[j], T[j + 1] - P[j + 1], T[j + 2] - P[j + 2]); lean += P[j] - T[j]; }
      const n = list.length, at = locate([x / n, y / n, z / n]);
      return { x: at[0], y: at[1], radius: (0.36 * now.scale * ZOOM * canvas.clientHeight) / 2 / at[2], loose: off / n, lean: lean / n };
    });
  }
  return {
    env, pose, pointer, frame, strike, advance, hurry, setClock(t) { clock = t; },
    show(name) { if (shape === shapes[name]) return false; shape = shapes[name]; return true; },
    locate,
    nodes: () => shapes.net.nodes(clock), get letters() { return shapes.word.centres; },
    prepare: (name) => shapes[name],
    balls,
    look: () => ({ P, S, tag: shape.tag, name: Object.keys(shapes).find((key) => shapes[key] === shape) }),
  };
}
