import assert from "node:assert/strict";
import { test } from "node:test";
import { frictionItems, liveRunItems, localGapItems, rankBacklog } from "./backlog-core.mjs";

const report = (failed, extra = {}) => ({
  tasks: ["AG-01", "AG-02"].map((taskId) => ({
    taskId,
    passed: !failed.includes(taskId),
    failures: failed.includes(taskId) ? [`${taskId} missing citation`] : [],
  })),
  totalCostUsd: 0.1,
  meanGroundingRatePct: 95,
  ...extra,
});
const run = (date, failed, extra, runs = []) => ({
  date,
  model: "claude-sonnet-5-5",
  payload: { report: report(failed, extra), runs },
});

test("flags a task that passed last run and fails now as a P0 regression", () => {
  const items = liveRunItems([run("2026-12-01", []), run("2026-12-08", ["AG-01"])]);
  assert.deepEqual(
    items.map((i) => [i.priority, i.id]),
    [["P0", "live-regression:AG-01"]],
  );
});

test("separates recurring failures from one-off failures", () => {
  const items = liveRunItems([
    run("2026-12-01", ["AG-02"]),
    run("2026-12-08", ["AG-02"]),
    run("2026-12-15", ["AG-02"]),
  ]);
  assert.equal(items[0].id, "live-recurring:AG-02");
  assert.equal(liveRunItems([run("2026-12-15", ["AG-02"])])[0].id, "live-failure:AG-02");
});

test("reports run errors, cost growth and grounding drops", () => {
  const items = liveRunItems([
    run("2026-12-01", []),
    run("2026-12-08", [], { totalCostUsd: 0.2, meanGroundingRatePct: 80 }, [
      { taskId: "AG-01", error: "timeout" },
    ]),
  ]);
  assert.deepEqual(items.map((i) => i.id).sort(), [
    "cost:claude-sonnet-5-5",
    "grounding:claude-sonnet-5-5",
    "live-error:AG-01",
  ]);
});

test("lists tasks missing from the local baseline and parses friction routes", () => {
  const gaps = localGapItems([{ id: "AG-01", category: "review" }, { id: "AG-02" }], {
    passedTaskIds: ["AG-01"],
  });
  assert.deepEqual(
    gaps.map((i) => i.id),
    ["local-gap:AG-02"],
  );
  const friction = frictionItems("## `/thesis/[id]` · 4\n\n- note\n\n## `/inbox` · 1\n");
  assert.deepEqual(
    rankBacklog(friction).map((i) => [i.priority, i.id]),
    [
      ["P1", "friction:/thesis/[id]"],
      ["P3", "friction:/inbox"],
    ],
  );
});
