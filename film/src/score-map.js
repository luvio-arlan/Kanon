// One clock for picture and music. 80 BPM, four beats to a bar, three seconds to a bar.
export const BPM = 80;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const DURATION = 90;

export const CUE = {
  noise: 0,
  cut: 9,
  note: 10,
  stretch: 12,
  voices: [15, 27, 33, 39, 45],
  agent: 51,
  audit: 54,
  approve: 57,
  mcp: 60,
  tutti: 63,
  score: 69,
  release: 75,
  mark: 78,
  end: 90,
};

// Every pluck the audience sees is a note they hear: [time, string, strength].
export const PLUCKS = [
  [12, 0, 0.55],
  [15, 0, 1], [18, 0, 0.6], [21, 0, 0.8], [24, 0, 0.6],
  [27, 1, 1], [30, 1, 0.7], [30, 0, 0.45],
  [33, 2, 1], [34.5, 1, 0.5], [36, 2, 0.8], [36, 0, 0.5],
  [39, 3, 1], [40.5, 2, 0.5], [42, 3, 0.8], [42, 1, 0.5],
  [45, 4, 1], [46.5, 3, 0.6], [48, 4, 0.8], [48, 2, 0.6], [49.5, 1, 0.6], [49.5, 0, 0.6],
  [63, 0, 1], [63, 1, 1], [63, 2, 1], [63, 3, 1], [63, 4, 1],
  [66, 0, 0.8], [66, 2, 0.8], [66, 4, 0.8], [67.5, 1, 0.8], [67.5, 3, 0.8],
  [69, 0, 1], [69, 1, 1], [69, 2, 1], [69, 3, 1], [69, 4, 1],
  [72, 0, 0.8], [72, 2, 0.8], [72, 4, 0.8],
];
