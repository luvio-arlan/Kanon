import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  frictionItems,
  liveRunItems,
  localGapItems,
  rankBacklog,
  renderBacklog,
} from "./backlog-core.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const AGENTIC = `${ROOT}packages/ai/evals/agentic/`;
const RUN_FILE_RE = /^(\d{4}-\d{2}-\d{2})-(.+)\.json$/;

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function loadRuns(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => RUN_FILE_RE.exec(name))
    .filter(Boolean)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, date, model]) => ({ date, model, payload: readJson(`${dir}${name}`) }));
}

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i === -1 ? undefined : process.argv[i + 1];
}

const runsDir = argValue("--runs") ?? `${AGENTIC}runs/`;
const feedbackPath = argValue("--feedback");
const runs = loadRuns(runsDir.endsWith("/") ? runsDir : `${runsDir}/`);
const tasks = readJson(`${AGENTIC}tasks.json`).tasks;
const baseline = readJson(`${AGENTIC}baseline.json`);
const items = rankBacklog([
  ...liveRunItems(runs),
  ...localGapItems(tasks, baseline),
  ...(feedbackPath ? frictionItems(readFileSync(feedbackPath, "utf8")) : []),
]);
const sources = [
  runs.length
    ? `${runs.length} 次在线评测（最近 ${runs.at(-1).date} · ${runs.at(-1).model}）`
    : "无在线评测记录",
  `本地基线 ${baseline.passedTaskIds.length}/${tasks.length}`,
  feedbackPath ? `摩擦日志 ${feedbackPath}` : "未提供摩擦日志（--feedback）",
];
process.stdout.write(
  process.argv.includes("--json")
    ? `${JSON.stringify({ sources, items }, null, 2)}\n`
    : renderBacklog(items, sources),
);
if (process.argv.includes("--fail-on-p0") && items.some((i) => i.priority === "P0"))
  process.exit(1);
