// Photograph the real product for the film and the website: production build, demo workspace,
// offline upstreams. Run `pnpm build` first.
//   node tools/capture.mjs [name…]
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../lib/cdp.mjs";

const film = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(film, "..");
const web = join(repo, "apps/web");
const OUT = join(film, "shots");
const PORT = 3310;
const BASE = `http://127.0.0.1:${PORT}`;
const VIEW = { width: 1512, height: 945 };
const only = new Set(process.argv.slice(2));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const run = mkdtempSync(join(tmpdir(), "kanon-shots-"));
const data = join(run, "pgdata");
mkdirSync(data);
const local = { ...process.env, DATABASE_URL: "", DATABASE_URL_MIGRATE: "", KANON_DATA_DIR: data };
for (const key of ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"]) local[key] = "";
const seeded = execFileSync("pnpm", ["--silent", "--filter", "@kanon/ai", "demo:seed", "--json"], { cwd: repo, env: local, encoding: "utf8" });
const account = JSON.parse(seeded.split("\n").find((line) => line.startsWith("{")));
writeFileSync(join(run, "state.json"), JSON.stringify({ quotes: { MU: 108, NVDA: 138, TSM: 205 } }));
writeFileSync(join(run, "metrics.json"), '{"counts":{}}');

const server = spawn("pnpm", ["exec", "next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  cwd: web,
  stdio: ["ignore", "ignore", "inherit"],
  detached: true,
  env: {
    ...local,
    NODE_OPTIONS: `--import ${pathToFileURL(join(web, "e2e/support/mock-upstream.mjs")).href}`,
    KANON_SEC_USER_AGENT: "KANON-FILM film@example.com",
    KANON_E2E_RUN_DIR: run,
    KANON_E2E_STATE_FILE: join(run, "state.json"),
    KANON_E2E_METRICS_FILE: join(run, "metrics.json"),
  },
});

async function healthy() {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(`${BASE}/api/health`).catch(() => null);
    if (res?.ok) return;
    await wait(500);
  }
  throw new Error("server did not start");
}

const clickText = (text, root = "document") => `(() => {
  const el = [...${root}.querySelectorAll("button,a,[role=tab]")].find((b) => (b.innerText || b.getAttribute("aria-label") || "").trim().includes(${JSON.stringify(text)}) || (b.getAttribute("aria-label") || "").includes(${JSON.stringify(text)}));
  el?.click();
  return Boolean(el);
})()`;

async function main() {
  await healthy();
  const b = await launch({ ...VIEW, scale: 2 });
  const scheme = (value) => b.page("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
  const go = async (path, ms = 2600) => { await b.goto(`${BASE}${path}`); await wait(ms); };
  const click = async (text, ms = 1400) => {
    if (!(await b.evaluate(clickText(text)))) throw new Error(`no control: ${text}`);
    await wait(ms);
  };
  const shoot = async (name) => { writeFileSync(join(OUT, `${name}.png`), await b.screenshot()); process.stdout.write(`${name}\n`); };
  const shot = async (name, prepare) => {
    if (only.size && !only.has(name)) return;
    try { await prepare(); await shoot(name); } catch (err) { process.stdout.write(`${name}: ${err.message}\n`); await shoot(`${name}-failed`); }
  };

  await scheme("light");
  await go("/login", 1200);
  const status = await b.evaluate(`fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(${JSON.stringify({ phone: account.phone, password: account.password })})}).then((r)=>r.status)`);
  if (status !== 200) throw new Error(`login ${status}`);
  await go("/", 2500);
  const thesis = await b.evaluate(`Object.fromEntries([...document.querySelectorAll('a[href^="/thesis/"]')].map((a)=>[a.innerText.trim(),a.getAttribute("href").split("?")[0]]))`);
  const mu = thesis["美光科技"] ?? Object.values(thesis)[0];

  await shot("home-light", () => go("/"));
  await shot("home-dark", async () => { await scheme("dark"); await go("/"); });
  await scheme("light");
  for (const step of [1, 2, 3, 4, 5]) await shot(`step-${step}`, () => go(`${mu}?step=${step}`));
  await shot("agent-dock", async () => { await go(`${mu}?step=4`); await click("Agent"); });
  await shot("agent-full", async () => { await click("全屏"); });
  await shot("mcp", async () => { await go("/"); await click("工作台设置"); await click("MCP 服务"); });
  await shot("ledger", async () => { await go("/"); await click("账本"); });
  await shot("matrix", async () => { await go("/"); await click("横向赔率矩阵"); });
  await shot("valuation-dark", async () => { await scheme("dark"); await go(`${mu}?step=4`); });
  await b.close();
}

try { await main(); } finally {
  try { process.kill(-server.pid); } catch (err) { void err; }
  await wait(600);
  rmSync(run, { recursive: true, force: true });
}
