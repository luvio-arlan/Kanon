export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const ramp = (a, b, x) => clamp((x - a) / (b - a));
export const ease = {
  linear: (x) => x,
  io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  sine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
  out: (x) => 1 - (1 - x) ** 4,
  expo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  in: (x) => x ** 3,
};

// keys: [time, value, easing used to arrive at this key]
export function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e = "sine"] = keys[i];
    if (t < t1) {
      const [t0, v0] = keys[i - 1];
      return mix(v0, v1, ease[e]((t - t0) / (t1 - t0)));
    }
  }
  return keys.at(-1)[1];
}

export const wobble = (t, seed) =>
  Math.sin(t * 0.71 + seed * 5.1) * 0.5 + Math.sin(t * 1.37 + seed * 9.7) * 0.3 + Math.sin(t * 2.3 + seed * 3.3) * 0.2;

export const rad = (deg) => (deg * Math.PI) / 180;
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function viewMatrix(eye, target, roll = 0) {
  const z = norm(sub3(eye, target));
  const x0 = norm(cross([0, 1, 0], z));
  const y0 = cross(z, x0);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const x = x0.map((v, i) => v * c + y0[i] * s);
  const y = y0.map((v, i) => v * c - x0[i] * s);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}

export function perspective(fovDeg, aspect, near = 0.05, far = 200) {
  const f = 1 / Math.tan(rad(fovDeg) / 2);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}

export function rotation(yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return {
    right: [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr],
    up: [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr],
  };
}
