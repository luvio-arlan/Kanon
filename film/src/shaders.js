// All geometry is a pure function of time, so any frame can be rendered on its own.
const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const COMMON = `
uniform float uTime;
uniform float uModes[20];
uniform float uLit[5];
uniform float uGap;
uniform vec3 uVoice[5];
const float PI = 3.14159265;
const float HALF = 13.0;

float h11(float n) { return fract(sin(n * 127.1) * 43758.5453123); }
vec4 seedOf(float id) { return fract(sin(vec4(id * 12.9898, id * 78.233, id * 37.719, id * 93.9898) + vec4(1.3, 2.7, 4.1, 5.9)) * vec4(43758.5453, 22578.1459, 19642.3490, 36413.1287)); }
float gauss(float a, float b) { return sqrt(-2.0 * log(max(a, 1e-5))) * cos(6.2831853 * b); }

float swing(int v, float x) {
  float u = clamp((x + HALF) / (2.0 * HALF), 0.0, 1.0);
  float y = 0.0;
  for (int m = 0; m < 4; m++) y += uModes[v * 4 + m] * sin(float(m + 1) * PI * u);
  return y;
}
vec3 stringPoint(int v, float x) {
  return vec3(x, (2.0 - float(v)) * uGap + swing(v, x), 0.0);
}
`;

export const PARTICLE_VS = `${HEAD}${COMMON}
uniform mat4 uView, uProj;
uniform int uFormA, uFormB;
uniform float uMix, uChaos, uIntensity, uFocus, uAperture, uPx, uCount, uDensity, uZoom, uSpark;
uniform sampler2D uMark;
uniform vec3 uMarkAt;
out vec3 vColor;
out float vAlpha;
out float vSoft;

vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y * 0.9 + t * 0.7) + 0.6 * sin(p.z * 1.7 - t * 1.1) + 0.3 * sin(p.y * 3.1 + p.z * 2.3 + t * 2.0),
    sin(p.z * 0.8 + t * 0.6) + 0.6 * sin(p.x * 1.5 + t * 1.3) + 0.3 * sin(p.x * 2.9 - p.z * 2.1 - t * 1.7),
    sin(p.x * 0.7 - t * 0.5) + 0.6 * sin(p.y * 1.9 + t * 0.9) + 0.3 * sin(p.x * 3.3 + p.y * 1.9 + t * 2.3));
}

vec3 storm(vec4 s, float t, out vec3 color, out float power) {
  vec3 p = vec3((s.x - 0.5) * 26.0, (s.y - 0.5) * 14.0, 6.0 - s.z * 34.0);
  p.x = mod(p.x + t * (1.4 + 3.4 * s.w) * (s.w > 0.5 ? 1.0 : -0.6) + 13.0, 26.0) - 13.0;
  p += flow(p * 0.42, t * 0.9) * (0.7 + 1.9 * uChaos);
  p += flow(p * 1.7 + 4.0, t * 1.7) * 0.34 * uChaos;
  float k = fract(s.w * 91.7);
  vec3 cold = mix(vec3(0.16, 0.2, 0.42), vec3(0.52, 0.58, 0.86), k);
  color = k > 0.9 ? uVoice[int(fract(s.x * 57.0) * 5.0)] * 1.5 : cold;
  power = 0.5 + 0.9 * uChaos;
  return p;
}

vec3 strung(vec4 s, float t, out vec3 color, out float power) {
  int v = int(floor(s.w * 5.0));
  float g = fract(s.w * 5.0);
  float x = mod((s.x * 2.0 - 1.0) * HALF + t * (0.1 + 0.5 * g) + HALF, 2.0 * HALF) - HALF;
  vec3 p = stringPoint(v, x);
  float wide = pow(g, 6.0);
  float r = 0.012 + 0.09 * s.y + 1.5 * wide;
  float a = s.z * 6.2831853 + t * (0.3 + g);
  p.yz += vec2(cos(a), sin(a)) * r * (0.6 + 0.4 * sin(x * 0.6 + t));
  color = uVoice[v];
  power = uLit[v] * mix(0.95, 0.35, wide);
  return p;
}

vec3 rails(vec4 s, float t, out vec3 color, out float power) {
  int v = int(floor(s.w * 5.0));
  float g = fract(s.w * 5.0);
  float side = s.y > 0.5 ? 1.0 : -1.0;
  float z = -60.0 * s.x + 6.0;
  float bend = swing(v, z * 0.4 + 6.0);
  vec3 p = vec3(side * (4.9 + bend * 0.6), (2.0 - float(v)) * 0.92 + bend, z);
  float a = s.z * 6.2831853;
  p.xy += vec2(cos(a), sin(a)) * (0.015 + 0.5 * pow(g, 7.0));
  color = uVoice[v];
  power = 0.9;
  return p;
}

vec3 fan(vec4 s, float t, out vec3 color, out float power) {
  float path = floor(s.w * 240.0);
  vec4 q = seedOf(path + 11.0);
  float u = pow(s.x, 0.8);
  float drift = gauss(q.x, q.y);
  float walk = 0.0;
  for (int i = 1; i <= 5; i++) walk += sin(u * float(i) * 5.3 + q.z * 40.0 * float(i) + t * 0.25) / float(i);
  float y = drift * 1.35 * sqrt(u) + 0.5 * u + walk * 0.16 * sqrt(u);
  float x = -5.6 + 12.5 * u;
  vec3 p = vec3(x, y - 2.35, -2.5 + 2.6 * (q.w - 0.5) * u + 0.02 * s.y);
  vec3 low = vec3(0.42, 0.45, 0.72);
  vec3 up = uVoice[3];
  color = mix(low, up, smoothstep(-0.6, 0.9, y - 0.5 * u));
  float head = smoothstep(0.0, 0.03, u) ;
  power = head * (0.35 + 0.9 * exp(-abs(drift) * 1.3));
  return p;
}

vec3 sources(vec4 s, float t, out vec3 color, out float power) {
  float n = floor(s.w * 9.0);
  float a = n / 9.0 * 6.2831853 + 0.35;
  vec3 from = vec3(cos(a) * 11.5, sin(a) * 5.6, -9.0 + 7.0 * h11(n + 3.0));
  float u = fract(s.x + t * (0.09 + 0.05 * h11(n)));
  float e = u * u * (3.0 - 2.0 * u);
  vec3 to = vec3(0.0, 0.0, -1.5);
  vec3 p = mix(from, to, e);
  float lift = sin(PI * e);
  vec3 side = normalize(cross(to - from, vec3(0.0, 0.0, 1.0)));
  p += side * lift * (1.2 + 0.8 * sin(n * 2.1)) + vec3(0.0, 0.0, 1.4) * lift;
  float spread = 0.03 + 0.42 * pow(fract(s.w * 9.0), 4.0) * (1.0 - e) ;
  p += vec3(cos(s.y * 6.28), sin(s.y * 6.28), s.z - 0.5) * spread;
  color = uVoice[int(mod(n, 5.0))];
  power = smoothstep(0.0, 0.08, u) * (0.5 + 1.2 * e);
  return p;
}

vec3 marked(vec4 s, float id, float t, out vec3 color, out float power) {
  ivec2 size = textureSize(uMark, 0);
  int i = int(mod(id, float(size.x * size.y)));
  vec4 m = texelFetch(uMark, ivec2(i % size.x, i / size.x), 0);
  vec3 p = uMarkAt + vec3(m.xy * 2.75, (s.z - 0.5) * 0.1);
  p += flow(p * 1.3, t * 0.5) * 0.006;
  color = m.z > 0.5 ? vec3(1.0, 0.3, 0.1) : vec3(0.8, 0.84, 1.0);
  power = 0.8;
  return p;
}

vec3 form(int f, vec4 s, float id, float t, out vec3 color, out float power) {
  color = vec3(1.0);
  power = 1.0;
  if (f == 0) return storm(s, t, color, power);
  if (f == 1) { color = uVoice[0]; power = 1.0; return stringPoint(0, 0.0) + vec3(gauss(s.x, s.y), gauss(s.y, s.z), gauss(s.z, s.w)) * 0.03 * (0.3 + s.w * s.w); }
  if (f == 2) return strung(s, t, color, power);
  if (f == 3) return fan(s, t, color, power);
  if (f == 4) return sources(s, t, color, power);
  if (f == 5) return marked(s, id, t, color, power);
  if (f == 6) return rails(s, t, color, power);
  color = vec3(0.4, 0.46, 0.8);
  power = 0.5;
  return vec3((s.x - 0.5) * 24.0, (s.y - 0.5) * 12.0, 4.0 - s.z * 24.0) + flow(s.xyz * 7.0, t * 0.2) * 0.3;
}

void main() {
  float id = float(gl_VertexID);
  vec4 s = seedOf(id + 1.0);
  vec3 ca, cb;
  float pa, pb;
  vec3 a = form(uFormA, s, id, uTime, ca, pa);
  vec3 b = form(uFormB, s, id, uTime, cb, pb);
  float lag = 0.42 * fract(s.x * 17.3 + s.z * 3.1);
  float k = clamp((uMix - lag) / 0.58, 0.0, 1.0);
  k = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
  vec3 p = mix(a, b, k);
  p += flow(p * 0.7 + s.xyz * 2.0, uTime) * sin(PI * k) * (0.35 + 0.9 * s.w) * uSpark;
  vec4 eye = uView * vec4(p, 1.0);
  gl_Position = uProj * eye;
  float depth = max(-eye.z, 0.02);
  float core = (0.0068 + 0.0125 * pow(s.y, 9.0)) * uZoom;
  float blur = abs(1.0 - uFocus / depth) * uAperture;
  float size = core / depth * uPx;
  float full = min(size + blur * uPx * 0.02, uPx * 0.045);
  float px = max(full, 1.5);
  gl_PointSize = px;
  vAlpha = uIntensity * uDensity * mix(pa, pb, k) * pow(size / px, 1.45) * smoothstep(0.1, 0.9, depth);
  vColor = mix(ca, cb, k);
  vSoft = clamp((px - size * 2.0) / (size * 4.0 + 1.0), 0.0, 1.0);
  if (vAlpha < 0.0004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const PARTICLE_FS = `${HEAD}
in vec3 vColor;
in float vAlpha;
in float vSoft;
out vec4 frag;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float dot = exp(-d * d * 4.2);
  float disc = smoothstep(1.0, 0.86, d) * (0.62 + 0.38 * smoothstep(0.5, 0.95, d));
  float m = mix(dot, disc, vSoft);
  frag = vec4(vColor * vAlpha * m, 0.0);
}`;

export const STRING_VS = `${HEAD}${COMMON}
uniform mat4 uView, uProj;
uniform vec2 uRes;
uniform float uWidth, uReach;
out float vSide;
out vec3 vColor;
out float vU;
void main() {
  int v = gl_InstanceID;
  int seg = gl_VertexID / 2;
  float side = float(gl_VertexID % 2) * 2.0 - 1.0;
  float u = float(seg) / 700.0;
  float x = mix(-HALF, HALF, u) * uReach;
  float e = 2.0 * HALF / 700.0;
  vec4 a = uProj * uView * vec4(stringPoint(v, x), 1.0);
  vec4 b = uProj * uView * vec4(stringPoint(v, x + e), 1.0);
  vec2 dir = normalize((b.xy / b.w - a.xy / a.w) * uRes + 1e-6);
  float px = uWidth * uRes.y;
  a.xy += vec2(-dir.y, dir.x) * side * px / uRes * a.w;
  gl_Position = a;
  vSide = side;
  vU = u;
  vColor = uVoice[v] * uLit[v];
}`;

export const STRING_FS = `${HEAD}
in float vSide;
in vec3 vColor;
in float vU;
uniform float uGain;
out vec4 frag;
void main() {
  float d = abs(vSide);
  float core = exp(-d * d * 900.0) * 2.6;
  float halo = exp(-d * 7.0) * 0.16 * (1.0 - d);
  float ends = smoothstep(0.0, 0.1, vU) * smoothstep(1.0, 0.9, vU);
  frag = vec4((mix(vColor, vec3(1.0) * max(vColor.r, max(vColor.g, vColor.b)), 0.45) * core + vColor * halo) * uGain * ends, 0.0);
}`;

export const PLANE_VS = `${HEAD}
uniform mat4 uView, uProj;
uniform vec3 uAt, uRight, uUp;
uniform vec2 uSize;
uniform float uPad;
out vec2 vP;
out float vDepth;
void main() {
  vec2 c = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2)) * 2.0 - 1.0;
  vP = c * (uSize * 0.5 + uPad);
  vec4 eye = uView * vec4(uAt + uRight * vP.x + uUp * vP.y, 1.0);
  vDepth = -eye.z;
  gl_Position = uProj * eye;
}`;

export const PLANE_FS = `${HEAD}
in vec2 vP;
in float vDepth;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform vec4 uCrop;
uniform float uAlpha, uGlow, uFocus, uAperture, uSheen, uExposure, uPass, uPx;
uniform vec3 uTint;
out vec4 frag;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float d = box(vP, uSize * 0.5, 0.085);
  if (uPass < 0.5) {
    float g = exp(-max(d, 0.0) * 1.9) * 0.15 + exp(-max(d, 0.0) * 9.0) * 0.12;
    frag = vec4(uTint * g * uGlow * uAlpha * smoothstep(1.7, 0.6, max(d, 0.0)), 0.0);
    return;
  }
  float aa = max(fwidth(d), 1e-4);
  float mask = 1.0 - smoothstep(-aa, aa * 0.5, d);
  if (mask < 0.002) discard;
  vec2 uv = vec2(vP.x / uSize.x + 0.5, 0.5 - vP.y / uSize.y);
  uv = uCrop.xy + uv * uCrop.zw;
  float coc = abs(1.0 - uFocus / vDepth) * uAperture * uPx * 0.0052;
  float lod = max(0.0, log2(max(coc, 1.0)));
  vec3 c = vec3(0.0);
  if (lod < 0.02) c = texture(uTex, uv).rgb;
  else {
    vec2 r = dFdx(uv) * coc * 0.5, u = dFdy(uv) * coc * 0.5;
    float w = 0.0;
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 2.39996, q = sqrt((float(i) + 0.5) / 16.0);
      c += textureLod(uTex, uv + r * cos(a) * q + u * sin(a) * q, max(0.0, lod - 1.0)).rgb;
      w += 1.0;
    }
    c /= w;
  }
  c = pow(c, vec3(2.2)) * uExposure;
  float sweep = vP.x / uSize.x + vP.y / uSize.y * 0.35 - uSheen;
  c += vec3(0.9, 0.95, 1.0) * exp(-sweep * sweep * 60.0) * 0.1;
  float rim = smoothstep(-0.022, -0.004, d);
  c = mix(c, c * 0.8 + uTint * 0.75, rim * 0.6);
  frag = vec4(c, uAlpha * mask);
}`;

export const GLYPH_VS = `${HEAD}
uniform mat4 uView, uProj;
uniform float uTime, uSpeed;
out vec2 vUv;
out float vFade;
out float vTone;
flat out int vCell;
float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float id = float(gl_InstanceID);
  vec2 c = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2));
  float z = -34.0 + mod(h(id + 0.7) * 40.0 + uTime * uSpeed * (0.6 + h(id + 4.0)), 40.0);
  vec3 p = vec3((h(id) - 0.5) * 30.0, (h(id + 9.0) - 0.5) * 17.0, z);
  float s = 0.34 + 0.6 * pow(h(id + 2.0), 3.0);
  p.xy += (c - 0.5) * vec2(4.0, 1.0) * s;
  vec4 eye = uView * vec4(p, 1.0);
  gl_Position = uProj * eye;
  vUv = c;
  float cycle = floor(uTime * (1.5 + 5.0 * h(id + 6.0)));
  vCell = int(h(id * 3.1 + cycle) * 32.0);
  vTone = h(id + 13.0);
  vFade = smoothstep(-34.0, -20.0, z) * smoothstep(0.4, 2.6, -eye.z);
}`;

export const GLYPH_FS = `${HEAD}
in vec2 vUv;
in float vFade;
in float vTone;
flat in int vCell;
uniform sampler2D uTex;
uniform float uGain;
out vec4 frag;
void main() {
  vec2 cell = vec2(float(vCell % 4), float(vCell / 4));
  float a = texture(uTex, (cell + vec2(vUv.x, 1.0 - vUv.y)) / vec2(4.0, 8.0)).r;
  vec3 c = vCell % 5 == 0 ? vec3(1.0, 0.2, 0.26) : vCell % 5 == 1 ? vec3(0.16, 0.8, 0.58) : vec3(0.5, 0.57, 0.95);
  frag = vec4(c * a * vFade * uGain * (0.25 + 0.9 * vTone), 0.0);
}`;

export const FULL_VS = `${HEAD}
out vec2 vUv;
void main() {
  vUv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;

export const SKY_FS = `${HEAD}
in vec2 vUv;
uniform vec3 uTintA, uTintB;
uniform float uTime, uSky;
out vec4 frag;
float n(vec2 p) { return sin(p.x * 1.7 + uTime * 0.11 + sin(p.y * 1.3)) * sin(p.y * 1.9 - uTime * 0.09 + sin(p.x * 0.9)); }
void main() {
  vec2 p = (vUv - 0.5) * vec2(1.78, 1.0);
  float a = 0.5 + 0.5 * n(p * 2.1 + 1.0), b = 0.5 + 0.5 * n(p * 2.6 - 3.0);
  vec3 base = mix(vec3(0.0026, 0.003, 0.0085), vec3(0.008, 0.010, 0.028), smoothstep(0.9, 0.0, length(p)));
  vec3 c = base + uTintA * 0.026 * a * exp(-dot(p - vec2(-0.6, -0.35), p - vec2(-0.6, -0.35)) * 3.0)
                + uTintB * 0.022 * b * exp(-dot(p - vec2(0.65, 0.4), p - vec2(0.65, 0.4)) * 3.4);
  frag = vec4(c * uSky, 1.0);
}`;

export const COPY_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uTex;
uniform float uGain;
out vec4 frag;
void main() { frag = texture(uTex, vUv) * uGain; }`;

export const DOWN_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uTex;
uniform float uFirst;
out vec4 frag;
vec3 s(vec2 o) { vec3 c = texture(uTex, vUv + o / vec2(textureSize(uTex, 0))).rgb; if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.72, 1.5, l); c = min(c, vec3(14.0)); } return c; }
void main() {
  vec3 c = s(vec2(0.0)) * 0.25;
  c += (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125;
  c += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625;
  frag = vec4(c, 1.0);
}`;

export const UP_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uTex, uBase;
uniform float uSpread;
out vec4 frag;
void main() {
  vec2 e = 1.0 / vec2(textureSize(uTex, 0));
  vec3 c = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
    c += texture(uTex, vUv + vec2(float(x), float(y)) * e).rgb * float((2 - abs(x)) * (2 - abs(y)));
  frag = vec4(texture(uBase, vUv).rgb + c / 16.0 * uSpread, 1.0);
}`;

export const GRADE_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uTex, uBloom;
uniform vec2 uRes;
uniform float uBloomGain, uExposure, uAberration, uVignette, uGrain, uFrame;
uniform vec4 uWell;
uniform float uWellDepth;
out vec4 frag;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 d = vUv - 0.5;
  vec2 o = d * dot(d, d) * uAberration;
  vec3 c = vec3(texture(uTex, vUv - o).r, texture(uTex, vUv).g, texture(uTex, vUv + o).b);
  vec3 b = vec3(texture(uBloom, vUv - o * 2.0).r, texture(uBloom, vUv).g, texture(uBloom, vUv + o * 2.0).b);
  c += b * uBloomGain;
  c *= uExposure;
  vec2 q = (vUv - uWell.xy) / uWell.zw;
  c *= 1.0 - uWellDepth * exp(-dot(q, q) * 1.6);
  c *= 1.0 - uVignette * smoothstep(0.25, 0.95, length(d * vec2(1.15, 1.0)));
  vec3 mapped = mix(aces(c * 0.82), c, 0.0);
  mapped = pow(mapped, vec3(1.0 / 2.2));
  float l = dot(mapped, vec3(0.299, 0.587, 0.114));
  float g = hash(floor(vUv * uRes / 2.0) + uFrame * 17.0) - 0.5;
  mapped += g * uGrain * (0.35 + 0.65 * (1.0 - l));
  frag = vec4(mapped, 1.0);
}`;
