// The website plays the same scenes, reframed: `wide` leaves the left side free for text,
// `square` centres the object for phones. `login` is the picture beside the sign-in form. Cameras are [target, distance, yaw, pitch].
import { around, clamp, out } from "./math.js";
import { scenes } from "./scenes.js";

export const CLIPS = {
  quality: { from: 1, to: 9, wide: [[-1.6, 2.7, 0], 16.5, -2, 9], square: [[1.95, 2.75, 0], 17, -4, 9] },
  risk: { from: 1, to: 9, wide: [[-3.7, 2.4, 0], 22, 4, 9], square: [[0, 2.6, 0], 21.5, -8, 9] },
  source: { from: 1, to: 9, wide: [[-3.3, 2.9, 0], 20.5, 2, 8], square: [[0.3, 2.9, 0], 21.5, 2, 8] },
  value: { from: 1, to: 9, wide: [[-4, 2.35, 0.5], 20.5, 14, 14], square: [[0, 2.35, 0.5], 21.5, 16, 14] },
  rule: { from: 0.6, to: 9, wide: [[-4.4, 2.3, 0], 18.5, -6, 11], square: [[0.1, 2.3, 0], 18.5, -14, 11] },
  agent: { from: 0, to: 5, wide: [[-3.2, 2.6, 0], 23.5, -4, 8], square: [[0.45, 2.8, 0], 23, -4, 8] },
  jam: { from: 0, to: 2.28, login: [[0.6, 3.5, 0], 24.5, -58, 31] },
  mcp: { from: 0, to: 8, wide: [[-4.9, 0.4, 0], 23.5, 14, 40], square: [[0, 0.3, 0.2], 23.5, 14, 46] },
};
export function clipFrame(name, layout, b) {
  const { from, to, [layout]: view } = CLIPS[name];
  const now = Math.min(to, Math.max(from, b));
  const [target, dist, yaw, pitch] = view;
  const settle = 1 - out(clamp((now - from) / 2.2));
  const frame = scenes[name](now, true);
  return { ...frame, overlay: [], cam: { eye: around(target, dist * (1 + 0.1 * settle), yaw - 26 * settle, pitch + 8 * settle), target, fov: 30, aperture: 0.05 } };
}
