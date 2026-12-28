// KANON film renderer: headless Chrome over a pipe → frames → FFmpeg.
//   node render.mjs sheet 1.5              contact sheet, one still every 1.5 s
//   node render.mjs stills 17 33.5         stills at those seconds
//   node render.mjs video [--scale 2] [--fps 60] [--from 0 --to 90]
//   node render.mjs encode                 mux out/frames with out/score.wav
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./lib/cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "out");
const PAGE = pathToFileURL(join(here, "src/index.html")).href;
const [mode, ...args] = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback);
const log = (text) => process.stdout.write(`${text}\n`);

async function open(scale) {
  const b = await launch({ scale });
  b.onConsole((message) => log(`  page: ${message.slice(0, 600)}`));
  await b.goto(PAGE);
  return { b, info: await b.evaluate("window.__ready") };
}

async function stills(times, scale, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { b } = await open(scale);
  for (const [i, t] of times.entries()) {
    await b.evaluate(`__seek(${t})`);
    writeFileSync(join(dir, `${String(i).padStart(3, "0")}-${t.toFixed(2)}.png`), await b.screenshot());
  }
  await b.close();
}

async function sheet(step, from, to) {
  const times = [];
  for (let t = from + step / 2; t < to; t += step) times.push(Number(t.toFixed(2)));
  const dir = join(OUT, "sheet");
  await stills(times, 0.5, dir);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-pattern_type", "glob", "-i", join(dir, "*.png"), "-vf", `scale=640:-1,tile=4x${Math.ceil(times.length / 4)}:padding=6:color=0x555555`, "-frames:v", "1", join(OUT, "sheet.png")]);
}

async function video() {
  const scale = flag("scale", 2);
  const fps = flag("fps", 60);
  const workers = flag("workers", 4);
  const first = Math.round(flag("from", 0) * fps);
  const last = Math.round(flag("to", 90) * fps);
  const dir = join(OUT, "frames");
  mkdirSync(dir, { recursive: true });
  let done = 0;
  const started = Date.now();
  const timer = setInterval(() => log(`${done}/${last - first} · ${Math.round((Date.now() - started) / 1000)}s`), 20000);
  const queue = Array.from({ length: last - first }, (_, i) => first + i);
  const chunk = Math.ceil(queue.length / workers);
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const mine = queue.slice(w * chunk, (w + 1) * chunk);
    const { b } = await open(scale);
    for (const n of mine) {
      await b.evaluate(`__seek(${n / fps}, { fps: ${fps}, frame: ${n} })`);
      writeFileSync(join(dir, `${String(n).padStart(6, "0")}.jpg`), await b.screenshot("jpeg", 97));
      done++;
    }
    await b.close();
  }));
  clearInterval(timer);
  log(`rendered ${done} frames in ${Math.round((Date.now() - started) / 1000)}s`);
}

function encode(name, vf, crf, extra = []) {
  const fps = flag("fps", 60);
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", "-y", "-framerate", String(fps), "-i", join(OUT, "frames/%06d.jpg"), "-i", join(OUT, "score.wav"), "-vf", `${vf},format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-tune", "film", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", ...extra, join(OUT, name)], { stdio: ["ignore", "ignore", "inherit"] });
    p.on("exit", (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve()));
  });
}

mkdirSync(OUT, { recursive: true });
if (mode === "sheet") await sheet(Number(args[0] ?? 1.5), flag("from", 0), flag("to", 90));
else if (mode === "stills") await stills(args.filter((a) => /^[\d.]+$/.test(a)).map(Number), 1, join(OUT, "stills"));
else if (mode === "video") await video();
else if (mode === "encode") {
  log(`${readdirSync(join(OUT, "frames")).length} frames`);
  const size = "scale=1920:-2:flags=lanczos:in_range=pc:out_range=tv";
  await encode("kanon-film-1080p60.mp4", `${size},hqdn3d=1.6:1.3:5:4`, flag("crf", 24), ["-maxrate", "4600k", "-bufsize", "12M", "-b:a", "192k"]);
} else log("usage: node render.mjs sheet|stills|video|encode");
