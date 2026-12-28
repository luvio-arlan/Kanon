// The sign-in picture: the same K, standing in the same light.
//   node tools/login.mjs [seconds]
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../lib/cdp.mjs";
import { sharp } from "./sharp.mjs";

const film = join(dirname(fileURLToPath(import.meta.url)), "..");
const seconds = Number(process.argv[2] ?? 2.75);
const b = await launch({ width: 1200, height: 1400 });
await b.goto(pathToFileURL(join(film, "src/index.html")).href);
await b.evaluate("window.__ready");
await b.evaluate(`(async () => {
  const { createSwarm } = await import("../../marketing/swarm.js");
  document.body.innerHTML = '<canvas style="position:fixed;inset:0;width:1200px;height:1400px"></canvas>';
  const swarm = createSwarm(document.querySelector("canvas"), { count: 32000, eager: 4.4, sharpness: 2, firm: ["logo"] });
  Object.assign(swarm.pose, { x: 0.15, y: -0.82, scale: 0.68, yaw: -0.36, pitch: 0.1, back: [0.953, 0.957, 0.98] });
  swarm.env.quiet = [[-2.3, 0.85, 1.6, 2.7]];
  const steps = Math.round(${seconds} * 60);
  for (let i = 1; i <= steps; i++) swarm.advance(1 / 60, i === steps ? 1 : 0, () => {});
})()`);
await sharp(await b.screenshot()).webp({ quality: 90 }).toFile(join(film, "../apps/web/public/images/login.webp"));
await b.close();
