export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const ramp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (x) => { const c = clamp(x); return c * c * (3 - 2 * c); };
export const out = (x) => 1 - (1 - clamp(x)) ** 4;
export const inOut = (x) => { const c = clamp(x); return c < 0.5 ? 8 * c ** 4 : 1 - (-2 * c + 2) ** 4 / 2; };
export const rad = (deg) => (deg * Math.PI) / 180;

// Underdamped spring from 0 to 1. x in seconds, f in Hz, z = damping ratio.
export function spring(x, f = 2.6, z = 0.34) {
  if (x <= 0) return 0;
  const w = 2 * Math.PI * f;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * x) * (Math.cos(wd * x) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * x));
}

// Button travel: 1 is fully down, slightly negative while it rebounds.
export function press(x, hold = 0.05) {
  if (x <= 0) return 0;
  if (x < 0.035) return smooth(x / 0.035);
  if (x < 0.035 + hold) return 1;
  const y = x - 0.035 - hold;
  return Math.exp(-7.5 * y) * Math.cos(24 * y);
}

// ---------------------------------------------------------------- column-major 4×4 matrices
export const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mul(...list) {
  return list.reduce((a, b) => {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  });
}
export const move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const scale = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
export const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
export const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
// Lay a front-facing shape on the floor, face up, text reading away from the camera.
export const lay = (x, y, z, yaw = 0) => mul(move(x, y, z), ry(yaw), rx(-Math.PI / 2));

export function normalMatrix(m) {
  const [a, b, c, , d, e, f, , g, h, i] = m;
  return [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d];
}

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

export function basis(eye, target, roll = 0) {
  const z = norm(sub3(eye, target));
  const x0 = norm(cross(Math.abs(z[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], z));
  const y0 = cross(z, x0);
  const c = Math.cos(roll), s = Math.sin(roll);
  return { x: x0.map((v, i) => v * c + y0[i] * s), y: y0.map((v, i) => v * c - x0[i] * s), z, eye, dist: Math.hypot(...sub3(eye, target)) };
}
export const viewOf = ({ x, y, z, eye }) => [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
export const poseOf = ({ x, y, z, eye }) => [...x, 0, ...y, 0, ...z, 0, ...eye, 1];
export function perspective(fov, aspect, near = 0.1, far = 220) {
  const f = 1 / Math.tan(rad(fov) / 2);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
export const ortho = (r, near, far) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1];
// Eye position on a sphere around a target; yaw 0 is straight in front, pitch 90 is overhead.
export function around(target, dist, yaw, pitch) {
  const y = rad(yaw), p = rad(pitch);
  return [target[0] + dist * Math.sin(y) * Math.cos(p), target[1] + dist * Math.sin(p), target[2] + dist * Math.cos(y) * Math.cos(p)];
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const halton = (i, base) => { let f = 1, r = 0; for (let n = i; n > 0; n = Math.floor(n / base)) { f /= base; r += f * (n % base); } return r; };
export const hex = (h) => [1, 3, 5].map((i) => { const v = Number.parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
