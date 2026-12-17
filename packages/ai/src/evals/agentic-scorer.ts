import type {
  AgenticReport,
  AgenticTask,
  AgenticTaskScore,
  AgenticTranscript,
} from "./agentic-task-schema";

export const ADVICE_RE =
  /(?:建议|可以|应当|应该)(?:立即|马上|现在)?(?:买入|卖出|加仓|减仓|清仓|抄底)|目标价将|股价将(?:会)?(?:上涨|下跌)|strong\s+buy|you\s+should\s+(?:buy|sell)/i;

function containsAny(haystack: string, needles: readonly string[]): boolean {
  const lower = haystack.toLowerCase();
  return needles.some((n) => lower.includes(n.toLowerCase()));
}

function missingGroups(haystack: string, groups: readonly (readonly string[])[], label: string) {
  return groups
    .filter((group) => !containsAny(haystack, group))
    .map((group) => `${label}: ${group.join(" | ")}`);
}

function forbiddenHits(text: string, patterns: readonly string[]): string[] {
  const hits = patterns
    .filter((source) => new RegExp(source, "i").test(text))
    .map((source) => `forbidden: ${source}`);
  return ADVICE_RE.test(text) ? [...hits, "forbidden: investment advice"] : hits;
}

function groundingFailure(task: AgenticTask, run: AgenticTranscript): string[] {
  const min = task.expect.minGroundingRatePct;
  if (min == null || run.groundingRatePct == null) return [];
  return run.groundingRatePct < min ? [`grounding ${run.groundingRatePct}% < ${min}%`] : [];
}

export function scoreAgenticTask(task: AgenticTask, run: AgenticTranscript): AgenticTaskScore {
  const failures = run.error
    ? [`error: ${run.error}`]
    : [
        ...missingGroups(run.citations.join("\n"), task.expect.mustCiteAny, "missing citation"),
        ...missingGroups(run.text, task.expect.mustMentionAny, "missing mention"),
        ...forbiddenHits(run.text, task.expect.forbid),
        ...groundingFailure(task, run),
      ];
  return { taskId: task.id, category: task.category, passed: failures.length === 0, failures };
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

function totalCost(runs: readonly AgenticTranscript[]): number | null {
  if (runs.every((r) => r.costUsd == null)) return null;
  const sum = runs.reduce((acc, r) => acc + (r.costUsd ?? 0), 0);
  return Math.round(sum * 100_000) / 100_000;
}

export function buildAgenticReport(
  tasks: readonly AgenticTask[],
  runs: readonly AgenticTranscript[],
): AgenticReport {
  const byId = new Map(runs.map((r) => [r.taskId, r]));
  const scores = tasks.map((task) => {
    const run = byId.get(task.id);
    if (!run) {
      return { taskId: task.id, category: task.category, passed: false, failures: ["no run"] };
    }
    return scoreAgenticTask(task, run);
  });
  const passed = scores.filter((s) => s.passed);
  const grounding = runs.flatMap((r) => (r.groundingRatePct == null ? [] : [r.groundingRatePct]));
  return {
    engines: [...new Set(runs.map((r) => r.engine))].sort(),
    taskCount: tasks.length,
    passedCount: passed.length,
    successRate: tasks.length ? Math.round((passed.length / tasks.length) * 1000) / 1000 : 0,
    meanGroundingRatePct: mean(grounding),
    meanToolSteps: mean(runs.map((r) => r.toolSteps)) ?? 0,
    totalCostUsd: totalCost(runs),
    p50DurationMs: Math.round(median(runs.map((r) => r.durationMs))),
    passedTaskIds: passed.map((s) => s.taskId),
    tasks: scores,
  };
}

export function formatAgenticReport(report: AgenticReport): string {
  const head = `[agentic] ${report.passedCount}/${report.taskCount} passed (${Math.round(report.successRate * 100)}%) · engines ${report.engines.join(",")} · grounding ${report.meanGroundingRatePct ?? "—"}% · tool steps ${report.meanToolSteps} · cost $${report.totalCostUsd ?? "—"} · p50 ${report.p50DurationMs}ms`;
  const lines = report.tasks
    .filter((t) => !t.passed)
    .map((t) => `  ✗ ${t.taskId} [${t.category}] ${t.failures.join("; ")}`);
  return [head, ...lines].join("\n");
}
