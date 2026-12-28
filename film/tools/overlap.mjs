// Fails when beads of two different parts sink into each other once a shot has settled.
//   node tools/overlap.mjs
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../lib/cdp.mjs";
import { BEAT } from "../src/score-map.js";

const page = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "../src/index.html")).href;
const SETTLED = [[3, 6, 9, 11, 13, 15, 26, 35, 38], [42, 46, 50, 54, 58, 61, 66, 70], [74, 77, 79, 84.5, 87, 93, 98.5, 104]];
const CELL = 0.12, DEPTH = 0.7; // a pair overlaps when closer than 70% of touching distance

function count() {
  const { P, S, tag, name } = window.__swarm.look(), grid = new Map(), pairs = {};
  const cell = (i) => [0, 1, 2].map((a) => Math.floor(P[i * 3 + a] / CELL));
  tag.forEach((t, i) => { if (t >= 0 && S[i] > 0.005) { const key = cell(i).join(); (grid.get(key) ?? grid.set(key, []).get(key)).push(i); } });
  tag.forEach((t, i) => {
    if (t < 0 || S[i] <= 0.005) return;
    const [x, y, z] = cell(i);
    for (let n = 0; n < 27; n++) for (const j of grid.get([x + (n % 3) - 1, y + (Math.floor(n / 3) % 3) - 1, z + Math.floor(n / 9) - 1].join()) ?? []) {
      if (j <= i || tag[j] === t) continue;
      const apart = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
      if (apart < (S[i] + S[j]) * DEPTH) { const key = [t, tag[j]].sort().join("–"); pairs[key] = (pairs[key] ?? 0) + 1; }
    }
  });
  return { name, pairs };
}

const found = await Promise.all(SETTLED.map(async (beats) => {
  const b = await launch({ scale: 0.5 }), bad = [];
  await b.goto(page);
  await b.evaluate("window.__ready");
  let at = 0;
  for (const beat of beats) {
    for (const goal = Math.round(beat * BEAT * 60); at < goal; ) { at = Math.min(goal, at + 240); await b.evaluate(`__seek(${at}, false)`); }
    const { name, pairs } = await b.evaluate(`(() => { const CELL = ${CELL}, DEPTH = ${DEPTH}; return (${count})(); })()`);
    process.stdout.write(`beat ${beat} ${name}: ${Object.keys(pairs).length ? JSON.stringify(pairs) : "clear"}\n`);
    if (Object.keys(pairs).length) bad.push(beat);
  }
  await b.close();
  return bad;
}));
process.exitCode = found.flat().length ? 1 : 0;
