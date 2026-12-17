const PRIORITY_ORDER = ["P0", "P1", "P2", "P3"];
const COST_REGRESSION_RATIO = 1.25;
const GROUNDING_DROP_PTS = 5;

function failedIds(report) {
  return new Set(report.tasks.filter((t) => !t.passed).map((t) => t.taskId));
}

function taskFailures(report, taskId) {
  return report.tasks.find((t) => t.taskId === taskId)?.failures ?? [];
}

function evalItem(priority, kind, taskId, title, evidence) {
  return {
    priority,
    kind,
    id: `${kind}:${taskId}`,
    title,
    evidence,
    verify: "pnpm eval && pnpm eval:live",
  };
}

function runErrorItems(run) {
  return (run.payload.runs ?? [])
    .filter((r) => r.error)
    .map((r) => evalItem("P0", "live-error", r.taskId, `${r.taskId} 运行报错`, [r.error]));
}

function classifyFailure(taskId, latest, previous, recent) {
  const failures = taskFailures(latest.payload.report, taskId);
  if (previous && !failedIds(previous.payload.report).has(taskId)) {
    return evalItem("P0", "live-regression", taskId, `${taskId} 由通过变为失败`, failures);
  }
  const timesFailed = recent.filter((r) => failedIds(r.payload.report).has(taskId)).length;
  if (timesFailed >= 2) {
    const title = `${taskId} 近 ${recent.length} 次失败 ${timesFailed} 次`;
    return evalItem("P1", "live-recurring", taskId, title, failures);
  }
  return evalItem("P2", "live-failure", taskId, `${taskId} 本次失败`, failures);
}

export function liveRunItems(runs) {
  const latest = runs.at(-1);
  if (!latest) return [];
  const sameModel = runs.filter((r) => r.model === latest.model);
  const previous = sameModel.at(-2);
  const recent = sameModel.slice(-3);
  const failures = [...failedIds(latest.payload.report)].map((taskId) =>
    classifyFailure(taskId, latest, previous, recent),
  );
  return [...runErrorItems(latest), ...failures, ...trendItems(latest, previous)];
}

function trendItems(latest, previous) {
  if (!previous) return [];
  const now = latest.payload.report;
  const then = previous.payload.report;
  const items = [];
  if (
    now.totalCostUsd &&
    then.totalCostUsd &&
    now.totalCostUsd > then.totalCostUsd * COST_REGRESSION_RATIO
  ) {
    items.push({
      priority: "P2",
      kind: "cost",
      id: `cost:${latest.model}`,
      title: `${latest.model} 评测成本上升`,
      evidence: [`$${then.totalCostUsd.toFixed(3)} → $${now.totalCostUsd.toFixed(3)}`],
      verify: "pnpm eval:live",
    });
  }
  const g0 = then.meanGroundingRatePct;
  const g1 = now.meanGroundingRatePct;
  if (g0 !== null && g1 !== null && g0 - g1 >= GROUNDING_DROP_PTS) {
    items.push({
      priority: "P1",
      kind: "grounding",
      id: `grounding:${latest.model}`,
      title: `${latest.model} 引用核验率下降`,
      evidence: [`${g0}% → ${g1}%`],
      verify: "pnpm eval:live",
    });
  }
  return items;
}

export function localGapItems(tasks, baseline) {
  const passed = new Set(baseline.passedTaskIds);
  return tasks
    .filter((t) => !passed.has(t.id))
    .map((t) =>
      evalItem("P2", "local-gap", t.id, `${t.id} 本地引擎未通过`, [
        `${t.category} · ${t.question ?? t.kind}`,
      ]),
    );
}

export function frictionItems(markdown) {
  const items = [];
  for (const match of markdown.matchAll(/^## `([^`]+)` · (\d+)$/gm)) {
    const [, route, count] = match;
    items.push({
      priority: Number(count) >= 3 ? "P1" : "P3",
      kind: "friction",
      id: `friction:${route}`,
      title: `${route} 有 ${count} 条未处理摩擦`,
      evidence: [],
      verify: "pnpm feedback:export",
    });
  }
  return items;
}

export function rankBacklog(items) {
  return [...items].sort(
    (a, b) =>
      PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
      a.id.localeCompare(b.id),
  );
}

export function renderBacklog(items, sources) {
  const lines = ["# KANON 改进待办", "", `来源：${sources.join("；")}`, ""];
  if (items.length === 0) lines.push("没有待办：评测全部通过，无未处理摩擦。");
  for (const item of items) {
    lines.push(`- **${item.priority}** \`${item.id}\` ${item.title}`);
    for (const line of item.evidence.slice(0, 3)) lines.push(`  - ${line}`);
  }
  lines.push(
    "",
    "流程：取最高优先级一项 → 先写能复现的测试或评测任务 → 修复 → `pnpm check && pnpm eval` → 提交。",
  );
  return `${lines.join("\n")}\n`;
}
