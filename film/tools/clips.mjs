// Render the website's scenes into marketing/assets/scenes: a silent clip and its last frame.
//   node tools/clips.mjs stills [name…]   last frames only, into out/clips
//   node tools/clips.mjs all [name…]      clips and stills, then publish
//   node tools/clips.mjs login            the picture on the app's sign-in page
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../lib/cdp.mjs";
import { BEAT } from "../src/score-map.js";
import { sharp } from "./sharp.mjs";

const film = join(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(film, "out/clips"), site = join(film, "../marketing/assets/scenes");
const SIZES = { wide: [1920, 1080], square: [1080, 1080] };
const RANGE = { quality: [1, 9], risk: [1, 9], source: [1, 9], value: [1, 9], rule: [0.6, 9], agent: [0, 5], mcp: [0, 8] };
const FPS = 30;
const [mode, ...only] = process.argv.slice(2);
const names = only.length ? only : Object.keys(RANGE);
mkdirSync(work, { recursive: true });

async function run(layout) {
  const [width, height] = SIZES[layout];
  const b = await launch({ width, height });
  b.onConsole((m) => process.stdout.write(`page: ${m.slice(0, 400)}\n`));
  await b.goto(`${pathToFileURL(join(film, "src/index.html")).href}?size=${width}x${height}`);
  await b.evaluate("window.__ready");
  for (const name of names) {
    const [from, to] = RANGE[name], id = `${name}-${layout}`;
    await b.evaluate(`__clip("${name}", "${layout}", ${to}, { samples: ${mode === "all" ? 128 : 32}, still: true })`);
    const last = await b.screenshot();
    writeFileSync(join(work, `${id}.png`), last);
    if (mode !== "all") continue;
    const dir = join(work, id);
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    const frames = Math.round((to - from) * BEAT * FPS);
    for (let n = 0; n < frames; n++) {
      await b.evaluate(`__clip("${name}", "${layout}", ${from + n / FPS / BEAT})`);
      writeFileSync(join(dir, `${String(n).padStart(4, "0")}.jpg`), await b.screenshot("jpeg", 97));
    }
    const size = layout === "wide" ? "1600:900" : "840:840";
    execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", join(dir, "%04d.jpg"), "-vf", `scale=${size}:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p`, "-c:v", "libx264", "-preset", "veryslow", "-crf", "23", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", "-an", join(site, `${id}.mp4`)]);
    await sharp(last).resize(layout === "wide" ? 1920 : 960).webp({ quality: 86 }).toFile(join(site, `${id}.webp`));
    rmSync(dir, { recursive: true, force: true });
  }
  await b.close();
}
async function login() {
  const b = await launch({ width: 1200, height: 1400 });
  await b.goto(`${pathToFileURL(join(film, "src/index.html")).href}?size=1200x1400`);
  await b.evaluate("window.__ready");
  await b.evaluate('__clip("jam", "login", 2.28, { samples: 160, still: true })');
  await sharp(await b.screenshot()).webp({ quality: 88 }).toFile(join(film, "../apps/web/public/images/keys.webp"));
  await b.close();
}
if (mode === "login") await login();
else {
  if (mode === "all") mkdirSync(site, { recursive: true });
  await Promise.all(Object.keys(SIZES).map(run));
}
