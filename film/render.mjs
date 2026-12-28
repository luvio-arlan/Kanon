// KANON film renderer: headless Chrome over a pipe → frames → FFmpeg.
//   node render.mjs sheet 1 [--from 0 --to 107]   contact sheet, one still every beat
//   node render.mjs stills 17 33.5                full-size stills at those beats
//   node render.mjs video [--workers 4 --from 0 --to 50.4]
//   node render.mjs encode                        mux out/frames with out/score.wav
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./lib/cdp.mjs";
import { BEAT, DURATION } from "./src/score-map.js";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "out");
const PAGE = pathToFileURL(join(here, "src/index.html")).href;
const [mode, ...args] = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback);
const log = (text) => process.stdout.write(`${text}\n`);
const fresh = (name) => { const dir = join(OUT, name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); return dir; };
const ffmpeg = (...list) => execFileSync("ffmpeg", ["-v", "error", "-y", ...list.map(String)], { stdio: ["ignore", "ignore", "inherit"] });

// Split jobs into contiguous runs, one Chrome per run; each plays the springs up to its first frame.
async function shoot(jobs, { workers = 4, scale = 1, save }) {
  const size = Math.ceil(jobs.length / workers);
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, async (_, w) => {
    const b = await launch({ scale });
    b.onConsole((message) => log(`  page: ${message.slice(0, 600)}`));
    await b.goto(PAGE);
    await b.evaluate("window.__ready");
    for (const job of jobs.slice(w * size, (w + 1) * size)) {
      for (let at = job.from ?? 0; at < job.n - 1; at += 120) await b.evaluate(`__seek(${Math.min(at + 120, job.n - 1)}, false)`);
      await b.evaluate(`__seek(${job.n})`);
      await save(b, job);
    }
    await b.close();
  }));
}

async function stills(beats, scale, dir) {
  await shoot(beats.map((beat) => ({ n: Math.round(beat * BEAT * 60), beat })), { scale, workers: Math.min(4, beats.length), save: async (b, j) => writeFileSync(join(dir, `${j.beat.toFixed(2).padStart(6, "0")}.png`), await b.screenshot()) });
}

async function sheet(step) {
  const beats = [];
  for (let b = flag("from", 0) + step / 2; b < flag("to", DURATION / BEAT); b += step) beats.push(b);
  const dir = fresh("sheet");
  await stills(beats, 0.5, dir);
  const columns = flag("columns", 4);
  ffmpeg("-framerate", 1, "-pattern_type", "glob", "-i", join(dir, "*.png"), "-vf", `scale=640:-1,tile=${columns}x${Math.ceil(beats.length / columns)}:padding=6:color=0x555555`, "-frames:v", 1, join(OUT, "sheet.png"));
}

async function video() {
  const fps = flag("fps", 60), first = Math.round(flag("from", 0) * fps), last = Math.round(flag("to", DURATION) * fps);
  const dir = join(OUT, "frames");
  mkdirSync(dir, { recursive: true });
  const started = Date.now();
  let done = 0;
  const timer = setInterval(() => log(`${done}/${last - first} · ${Math.round((Date.now() - started) / 1000)}s`), 20000);
  await shoot(Array.from({ length: last - first }, (_, i) => ({ n: first + i, from: i ? first + i - 1 : 0 })), {
    workers: flag("workers", 4),
    save: async (b, j) => { writeFileSync(join(dir, `${String(j.n).padStart(6, "0")}.jpg`), await b.screenshot("jpeg", 98)); done++; },
  });
  clearInterval(timer);
  log(`rendered ${done} frames in ${Math.round((Date.now() - started) / 1000)}s`);
}

mkdirSync(OUT, { recursive: true });
if (mode === "sheet") await sheet(Number(args[0] ?? 1));
else if (mode === "stills") await stills(args.slice(0, args.findIndex((a) => a.startsWith("--")) >>> 0).map(Number), 1, fresh("stills"));
else if (mode === "video") await video();
else if (mode === "encode") {
  log(`${readdirSync(join(OUT, "frames")).length} frames`);
  // Thousands of beads moving at once need the high ceiling: at 7 Mbps the crowded shots fall apart into blocks.
  ffmpeg("-framerate", flag("fps", 60), "-i", join(OUT, "frames/%06d.jpg"), "-i", join(OUT, "score.wav"),
    "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", flag("crf", 24), "-maxrate", "25M", "-bufsize", "40M",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "224k", "-movflags", "+faststart", "-shortest", join(OUT, "kanon-film-1080p60.mp4"));
} else log("usage: node render.mjs sheet|stills|video|encode");
