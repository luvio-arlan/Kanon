const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;`;

// One mesh draws every slab, key, capsule and ball: corners, rounding and bevel are uniforms.
// uKind: 0 slab · 1 inflated glyph (stacked SDF layers) · 2 floor/wall that only shows shadows
export const VS = `${HEAD}
layout(location=0) in vec4 aCorner;
layout(location=1) in vec4 aRing;
uniform mat4 uVP, uM, uKeyM, uDomeM; uniform mat3 uN;
uniform vec4 uSize; uniform float uBevel, uLayers, uLayerJitter; uniform int uKind;
uniform vec3 uKeyDir, uDomeDir;
out vec3 vP, vN; out vec2 vUV; out float vCap, vLayer; out vec3 vKeyC, vDomeC;
void main(){
  vec3 p, n; vCap = 0.; vLayer = 0.;
  if (uKind == 0) {
    vec2 h = uSize.xy * .5; float r = uSize.w;
    p = vec3(aCorner.xy * (h - r) + aCorner.zw * (r - uBevel + uBevel * aRing.x), aRing.z * (uSize.z * .5 - uBevel) + uBevel * aRing.y);
    if (aRing.w > .5) p.xy = vec2(0.);
    n = vec3(aCorner.zw * aRing.x, aRing.y);
    vUV = p.xy / uSize.xy + .5;
    vCap = aRing.y > .999 ? 1. : 0.;
  } else if (uKind == 1) {
    vLayer = uLayers < 1.5 ? 1. : clamp((float(gl_InstanceID) + uLayerJitter) / (uLayers - 1.), 0., 1.) * 2. - 1.;
    p = vec3(aCorner.xy * uSize.xy * .5, vLayer * uSize.z * .5);
    n = vec3(0., 0., 1.); vUV = aCorner.xy * .5 + .5;
  } else {
    p = vec3(aCorner.xy * 90., 0.); n = vec3(0., 0., 1.); vUV = vec2(0.);
  }
  vec4 w = uM * vec4(p, 1.);
  vP = w.xyz; vN = uN * n;
  vec3 g = normalize(vN);
  vec4 k = uKeyM * vec4(vP + g * .02, 1.); vKeyC = k.xyz * .5 + .5;
  vec4 d = uDomeM * vec4(vP + g * .03, 1.); vDomeC = d.xyz * .5 + .5;
  gl_Position = uVP * w;
}`;

const GLYPH = `
uniform sampler2D uTex; uniform vec4 uSize; uniform float uBevel, uSpread;
float sdf(vec2 uv){ return (texture(uTex, uv).r - .5) * 2. * uSpread; }
float inset(float layer){ float a = (1. - abs(layer)) * uSize.z * .5; if (uBevel <= 0. || a >= uBevel) return 0.; float q = uBevel - a; return uBevel - sqrt(max(0., uBevel * uBevel - q * q)); }`;

export const DEPTH_FS = `${HEAD}
${GLYPH}
uniform int uKind; in vec2 vUV; in float vLayer; in float vCap;
void main(){ if (uKind == 1 && sdf(vUV) < inset(vLayer)) discard; }`;

export const FS = `${HEAD}
${GLYPH}
uniform int uKind; uniform mat3 uN;
uniform vec3 uColor, uColor2, uBg, uShade, uEye, uKeyDir, uDomeDir;
uniform vec3 uCentre; uniform float uReach;
uniform float uRough, uCoat, uDish, uHasTex, uGlow, uDomeNorm, uIris, uFade;
uniform sampler2DShadow uKeyMap, uDomeMap;
in vec3 vP, vN; in vec2 vUV; in float vCap, vLayer; in vec3 vKeyC, vDomeC;
layout(location=0) out vec4 o;
float lit(sampler2DShadow m, vec3 c, float bias, float uBlur){
  if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
  float s = 0.; vec2 e = uBlur / vec2(textureSize(m, 0));
  for (int i = 0; i < 4; i++) s += texture(m, vec3(c.xy + (vec2(i & 1, i >> 1) - .5) * e, c.z - bias));
  return s * .25;
}
float box(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
// A photo studio: one big overhead softbox, two side strips, a bright horizon in the backdrop colour.
vec3 studio(vec3 r, float rough){
  float w = .05 + rough * .7;
  vec3 c = mix(uBg * .55, mix(uBg, vec3(1.), .55), smoothstep(-.35, .6, r.y));
  c += vec3(1.9) * box(r.x, -.55, .5, w) * box(r.z, -.35, .6, w) * smoothstep(.2, .65, r.y);
  c += vec3(1.1) * box(atan(r.x, r.z), -1.35, -.95, w) * box(r.y, -.05, .75, w);
  c += vec3(.8) * box(atan(r.x, r.z), 1.1, 1.4, w) * box(r.y, -.05, .75, w);
  return c;
}
void main(){
  float key = lit(uKeyMap, vKeyC, .0016, 2.), dome = lit(uDomeMap, vDomeC, .003, 9.);
  if (uKind == 2) {
    vec3 n = normalize(vN);
    float s = .56 * key + .44 * dome * max(dot(n, uDomeDir), 0.) / uDomeNorm;
    float glow = exp(-dot(vP - uCentre, vP - uCentre) / (uReach * uReach));
    o = vec4(uBg * (.985 + .075 * glow) * mix(uShade, vec3(1.), s), 1.); return;
  }
  vec3 n = normalize(vN), base = uColor;
  if (uKind == 1) {
    float d = sdf(vUV); if (d < inset(vLayer)) discard;
    vec2 e = vec2(1.6) / vec2(textureSize(uTex, 0));
    vec2 g = vec2(sdf(vUV + vec2(e.x, 0.)) - sdf(vUV - vec2(e.x, 0.)), sdf(vUV + vec2(0., e.y)) - sdf(vUV - vec2(0., e.y)));
    float k = uBevel > 0. ? clamp(1. - d / uBevel, 0., 1.) : 0.;
    vec3 l = vec3(-(length(g) > 1e-5 ? normalize(g) : vec2(0.)) * k, sqrt(max(0., 1. - k * k)) * (vLayer < 0. ? -1. : 1.));
    n = normalize(uN * l);
  } else if (vCap > .5) {
    if (uDish != 0.) n = normalize(uN * vec3((.5 - vUV) * uDish, 1.));
    if (uHasTex > .5) { vec4 t = texture(uTex, vUV); base = mix(base, t.rgb, t.a); }
  }
  vec3 v = normalize(uEye - vP);
  if (uIris > 0.) {
    float a = dot(n, normalize(vec3(.5, .6, .4))) * .5 + .5, b = n.x * .5 + .5;
    vec3 c = mix(vec3(.04, .3, 1.), vec3(.5, .08, 1.), smoothstep(.05, .45, b));
    c = mix(c, vec3(1., .07, .3), smoothstep(.35, .68, b)); c = mix(c, vec3(1., .38, .03), smoothstep(.6, .92, b + (a - .5) * .4));
    c = mix(c, vec3(1., .62, .75), smoothstep(.8, 1., a) * .55);
    base = mix(base, c, uIris);
  }
  if (uGlow >= 1.) { o = vec4(base, 1.) ; if (uFade < 1.) o = vec4(mix(uBg, base, uFade), 1.); return; }
  float nk = max(dot(n, uKeyDir), 0.), nd = max(dot(n, uDomeDir), 0.);
  vec3 diffuse = base * (vec3(1.02, 1., .97) * .9 * nk * key + vec3(.97, .99, 1.) * 1.06 * nd * dome);
  diffuse += base * mix(uBg, vec3(1.), .35) * (.2 + .12 * (1. - n.y));
  vec3 r = reflect(-v, n);
  float fr = .035 + .5 * pow(1. - max(dot(n, v), 0.), 5.) * (1. - uRough * .7);
  vec3 h = normalize(v + uKeyDir);
  float p = mix(420., 24., sqrt(uRough));
  vec3 spec = studio(r, uRough) * fr * mix(.45, 1., dome) + vec3(1.) * pow(max(dot(n, h), 0.), p) * mix(.9, .06, uRough) * key;
  o = vec4(mix(diffuse, base, uGlow) + spec * uCoat, 1.);
}`;

export const QUAD_VS = `${HEAD}
out vec2 vUV; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUV = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
export const ADD_FS = `${HEAD}
uniform sampler2D uTex; uniform float uGain; in vec2 vUV; out vec4 o; void main(){ o = texture(uTex, vUV) * uGain; }`;
export const RESOLVE_FS = `${HEAD}
uniform sampler2D uTex; uniform float uSeed; in vec2 vUV; out vec4 o;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 c = max(texture(uTex, vUV).rgb, 0.);
  vec3 k = max(c - .9, 0.); c = min(c, .9) + .1 * (1. - exp(-k / .1));
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`;
