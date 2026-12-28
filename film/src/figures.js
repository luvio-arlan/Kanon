// Shapes that only the film needs: words set in beads, and the noise of the market.
import { INK, inflate, PEARL, Pile, rand, VOICES } from "../../marketing/shapes.js";

// Each character is one tag, so it can arrive on its own beat.
function lettering(n, text, colours, size = 2.1) {
  const pile = new Pile(), chars = [...text], font = `900 ${size * 110}px "Geist", "Noto Sans SC"`, pen = document.createElement("canvas").getContext("2d");
  pen.font = font;
  const wide = chars.map((c) => pen.measureText(c).width + size * 4);
  inflate(n * 0.95, wide.reduce((a, b) => a + b) / 110 + 0.24, size * 1.25, (g) => {
    g.font = font;
    let x = 13;
    chars.forEach((c, i) => { g.fillStyle = `rgb(${i * 40},0,0)`; g.fillText(c, x, size * 112); x += wide[i]; });
  }, size * 0.075, (x, y, z, hit, r, f) => pile.add(x, y, z, colours[(hit - 1) % colours.length], r, Math.min(chars.length, hit), f));
  return pile.seal(n, {
    rigid: 1,
    live(T, _, { p, tag }, env) {
      for (let i = 0; i < n; i++) {
        const o = i * 3, k = tag[i], late = k > 0 && k > (env.risen ?? 9);
        T[o] = p[o]; T[o + 1] = p[o + 1] - (late ? 4.6 : 0) + (k > 0 && env.hop ? env.hop[k - 1] ?? 0 : 0); T[o + 2] = p[o + 2];
      }
    },
  });
}

export function figures(n) {
  const [red, amber, blue, green, violet] = VOICES;
  const storm = new Pile();
  for (let i = 0; i < n; i++) storm.add(rand() * Math.PI * 2, rand(), rand(), [red, green, PEARL, INK, amber, blue][Math.floor(rand() ** 1.5 * 6)], 0.014 + rand() ** 4 * 0.055, 1 + Math.floor(rand() * 5));
  return {
    look: lettering(n, "看懂", [blue], 2.9),
    company: lettering(n, "一家公司", [red], 2),
    also: lettering(n, "也可以", [violet], 2.4),
    light: lettering(n, "很轻快", [PEARL], 2.4),
    before: lettering(n, "32%", [INK], 2.7),
    after: lettering(n, "29%", [green], 2.7),
    storm: storm.seal(n, {
      live(T, t, { p, tag }, env) {
        const swell = 1 + env.pulse * 0.5;
        for (let i = 0; i < n; i++) {
          const o = i * 3, a = p[o] + t * (1.5 - p[o + 1]) * 1.5, r = (2 + p[o + 1] ** 0.8 * 3) * swell, k = tag[i];
          T[o] = Math.cos(a) * r;
          T[o + 1] = Math.sin(a * k + t * 2.2 + p[o + 2] * 5) * 0.55 * (0.4 + p[o + 1]) + (p[o + 2] - 0.5) * 0.5;
          T[o + 2] = Math.sin(a) * r * 0.8;
        }
      },
    }),
  };
}
