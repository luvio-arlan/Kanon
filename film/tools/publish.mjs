// Publish finished work out of film/out and film/shots.
//   node tools/publish.mjs images   screenshots → docs/assets
//   node tools/publish.mjs film     film, poster and share card → marketing/assets, docs/assets
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const film = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(film, "..");
const site = join(repo, "marketing/assets");
const docs = join(repo, "docs/assets");
const store = join(repo, "node_modules/.pnpm");
const pkg = readdirSync(store).filter((name) => name.startsWith("sharp@")).sort().at(-1);
const sharp = createRequire(join(store, pkg, "node_modules/sharp/package.json"))("sharp");
const master = join(film, "out/kanon-film-1080p60.mp4");
const still = (seconds) => execFileSync("ffmpeg", ["-v", "error", "-ss", String(seconds), "-i", master, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 64 * 1024 * 1024 });
const screenshot = (from, to) => sharp(join(film, "shots", `${from}.png`)).resize(2000, 1250, { fit: "cover", position: "top" }).webp({ quality: 84 }).toFile(join(docs, `${to}.webp`));
mkdirSync(docs, { recursive: true });

if (process.argv[2] === "images") {
  await Promise.all([screenshot("home-light", "home-light"), screenshot("home-dark", "home-dark"), screenshot("agent-dock", "valuation-agent")]);
}
if (process.argv[2] === "film") {
  const strings = still(13);
  await sharp(strings).jpeg({ quality: 84, mozjpeg: true }).toFile(join(site, "film-poster.jpg"));
  await sharp(strings).resize(1600, 900).webp({ quality: 84 }).toFile(join(docs, "film-poster.webp"));
  await sharp(still(86.5)).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 86, mozjpeg: true }).toFile(join(site, "og.jpg"));
  copyFileSync(master, join(site, "kanon-film.mp4"));
}
