// The one timetable shared by picture and sound. Times are in beats; 128 BPM.
export const BPM = 128;
export const BEAT = 60 / BPM;
export const DURATION = 50.4;

export const SHOTS = [
  ["drop", 0], ["keys", 4], ["type", 8],
  ["field", 16], ["top", 20], ["macro", 22], ["pick", 24], ["five", 28],
  ["quality", 32], ["risk", 40], ["source", 48], ["value", 56], ["rule", 64],
  ["agent", 72], ["approve", 76], ["mcp", 80],
  ["montage", 88], ["jam", 92], ["logo", 96], ["end", 110],
].map(([name, at], i, all) => ({ name, at, to: all[i + 1]?.[1] ?? at }));

// Where something is pressed, popped or thrown: [absolute beat, kind, voice 0–4 or strength]
const at = (start, kind, list) => list.map(([b, v = 0]) => [start + b, kind, v]);
export const CUES = [
  ...at(0, "land", [[1, 0]]), ...at(0, "bounce", [[2, 0], [2.75, 1], [3.25, 2], [3.5, 3]]),
  ...at(4, "press", [[0, 0], [1, 1], [2, 2], [3, 3]]),
  ...at(8, "pop", [[0, 0], [0.25, 2], [2, 0], [2.25, 1], [2.5, 2], [2.75, 3], [4, 0], [4.25, 1], [4.5, 2], [6, 0], [6.25, 2], [6.5, 4]]),
  ...at(16, "ripple", [[0], [1], [2], [3], [4], [5]]),
  ...at(24, "press", [[2, 4]]), ...at(24, "pop", [[0, 0]]),
  ...at(28, "press", [[1, 0], [1.5, 1], [2, 2], [2.5, 3], [3, 4]]),
  ...at(32, "press", [[0, 0]]), ...at(32, "pop", [[1, 0]]), ...at(32, "switch", [[2, 0], [3, 1], [5, 2]]), ...at(32, "chime", [[6, 0]]),
  ...at(40, "press", [[0, 1]]), ...at(40, "pop", [[1, 0], [1.25, 1], [1.5, 2]]), ...at(40, "flip", [[2, 0], [3, 1], [4, 2]]), ...at(40, "bounce", [[5, 0], [6, 1], [7, 2]]),
  ...at(48, "press", [[0, 2]]), ...at(48, "swipe", [[2]]), ...at(48, "pop", [[3, 2], [5, 3]]), ...at(48, "chime", [[6, 1]]),
  ...at(56, "press", [[0, 3]]), ...at(56, "bounce", [[2, 0], [3, 1], [4, 2], [5, 1], [6, 2], [7, 4]]),
  ...at(64, "press", [[0, 4]]), ...at(64, "land", [[1, 1], [2, 2], [3, 3]]), ...at(64, "bounce", [[4.5, 4], [6, 3]]),
  ...at(72, "land", [[0, 0]]), ...at(72, "pop", [[1, 1], [2, 3], [2.5, 4]]),
  ...at(76, "press", [[1.5, 4]]), ...at(76, "sparkle", [[1.5]]),
  ...at(80, "snap", [[0.5, 0], [1, 1], [1.5, 2], [2, 3], [2.5, 4], [3, 2]]), ...at(80, "ripple", [[4], [5], [6], [7]]),
  ...at(92, "press", [[0, 0], [0.75, 2], [1.5, 4], [2, 1], [2.5, 3], [3, 4]]),
  ...at(96, "land", [[0, 0]]), ...at(96, "bounce", [[1, 0], [1.5, 1], [2, 2], [2.5, 3], [3, 4]]), ...at(96, "chime", [[4, 2]]),
];
