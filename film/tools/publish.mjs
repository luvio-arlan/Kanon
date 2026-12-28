// Publish finished work out of film/out and film/shots.
//   node tools/publish.mjs images   screenshots → docs/assets
//   node tools/publish.mjs film     film, poster and share card → marketing/assets, docs/assets
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BEAT } from "../src/score-map.js";
import { sharp } from "./sharp.mjs";

const film = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(film, "../marketing/assets");
const docs = join(film, "../docs/assets");
const master = join(film, "out/kanon-film-1080p60.mp4");
const still = (beat) => execFileSync("ffmpeg", ["-v", "error", "-ss", String(beat * BEAT), "-i", master, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 64 * 1024 * 1024 });
const screenshot = (from, to) => sharp(join(film, "shots", `${from}.png`)).resize(2000, 1250, { fit: "cover", position: "top" }).webp({ quality: 84 }).toFile(join(docs, `${to}.webp`));
mkdirSync(docs, { recursive: true });

if (process.argv[2] === "images") {
  await Promise.all([screenshot("home-light", "home-light"), screenshot("home-dark", "home-dark"), screenshot("agent-dock", "valuation-agent")]);
}
if (process.argv[2] === "film") {
  const mark = still(3.92);
  await sharp(mark).jpeg({ quality: 86, mozjpeg: true }).toFile(join(site, "film-poster.jpg"));
  await sharp(mark).resize(1600, 900).webp({ quality: 86 }).toFile(join(docs, "film-poster.webp"));
  await sharp(still(103.6)).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 88, mozjpeg: true }).toFile(join(site, "og.jpg"));
  copyFileSync(master, join(site, "kanon-film.mp4"));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", master, "-vf", "scale=1280:-2:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "16M", "-bufsize", "24M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", join(site, "kanon-film-small.mp4")]);
}
