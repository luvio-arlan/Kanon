import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const wantsLive =
  args.includes("--live") ||
  (!args.includes("--offline") && process.env.KANON_EVAL_MODE === "live");
const offline = !wantsLive;

if (
  wantsLive &&
  !["GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"].some((key) => process.env[key]?.trim())
) {
  process.stderr.write(
    "[kanon eval:live] FAIL: GEMINI_API_KEY, OPENAI_API_KEY or ANTHROPIC_API_KEY is required for live eval.\n",
  );
  process.exit(1);
}

const banner = offline
  ? "[kanon eval] 评分器自检 + 生产 FTS 召回与 AI IC 防御回归 (offline scorer self-check + PGlite GIN FTS)..."
  : "[kanon eval:live] 在线 AI IC 准确率评测 + 生产 FTS 召回回归 (live)...";
process.stdout.write(`${banner}\n`);

const res = spawnSync(
  "pnpm",
  [
    "--filter",
    "@kanon/ai",
    "exec",
    "vitest",
    "run",
    "src/retrieval/golden-eval.test.ts",
    "src/retrieval/fts-recall.test.ts",
    "src/agent/ai-ic-v2.test.ts",
    "src/agent/research-review.test.ts",
    "src/verification/verification.test.ts",
    "src/agent/autonomous-ic.test.ts",
    "src/evals/agentic-eval.test.ts",
    ...(wantsLive ? ["src/retrieval/live-ic.test.ts", "src/evals/agentic-live.test.ts"] : []),
  ],
  {
    stdio: "inherit",
    env: { ...process.env, KANON_EVAL_MODE: offline ? "offline" : "live" },
  },
);

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}
process.stdout.write(
  offline
    ? "[kanon eval] PASS: 评分器自检 + PGlite GIN FTS Recall@6 生产检索 + IC 门禁 + Agentic 任务集无回退。\n"
    : "[kanon eval:live] PASS: 在线 IC 评测 + PGlite GIN FTS Recall@6 门禁通过。\n",
);
