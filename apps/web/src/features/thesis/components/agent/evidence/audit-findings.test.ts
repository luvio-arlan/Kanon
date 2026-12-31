import assert from "node:assert/strict";
import test from "node:test";
import type { AgentTraceStep } from "@kanon/core";
import { auditFindings, auditReference, filterFindings } from "./audit-findings";

function step(
  stepIndex: number,
  finding: string,
  overrides: Partial<AgentTraceStep> = {},
): AgentTraceStep {
  return {
    stepIndex,
    finding,
    status: "done",
    durationMs: 2,
    label: "核验财务",
    citation: "样例 · 年度",
    toolName: "inspect_sec_forensics",
    ...overrides,
  };
}

test("the first visible finding has an attributable, completed result", () => {
  const traces = [
    step(1, "尚未同步财报", { citation: "SEC（待拉取）" }),
    step(2, "估值跑批中", { status: "running" }),
    step(3, "无法对照", { citation: "" }),
    step(4, "<untrusted_evidence_a>raw"),
    step(5, "法证 ROIC 15%"),
    step(6, "[假设情景·非财报基数]"),
  ];
  const evidence = auditFindings(traces);
  assert.deepEqual(
    evidence.map((s) => s.stepIndex),
    [5],
  );
  assert.equal(auditReference(evidence, "T1"), undefined);
  assert.equal(auditReference(evidence, "T5")?.finding, "法证 ROIC 15%");
  assert.equal(auditReference(evidence, "D0"), undefined);
});
test("searches by trace id, source, finding, and tool label without renumbering", () => {
  const rows = auditFindings([
    step(8, "账龄", { citation: "年报", label: "应收核对" }),
    step(16, "营收 +2.5%"),
  ]);
  for (const q of ["年报", "应收", "t8", "账龄"]) {
    assert.deepEqual(
      filterFindings(rows, q).map((s) => s.stepIndex),
      [8],
    );
  }
  assert.deepEqual(
    filterFindings(rows, "T16").map((s) => s.stepIndex),
    [16],
  );
  assert.deepEqual(filterFindings(rows, "t1"), []);
  assert.equal(filterFindings(rows, " ").length, 2);
});
