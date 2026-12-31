import assert from "node:assert/strict";
import test from "node:test";
import { INTAKE_LOCAL_ONLY_MARKER, type ResearchNote, type ThesisDetail } from "@kanon/core";
import { type AskExchange, buildAskHistory } from "./ask-history";
import {
  applyComposerOption,
  buildReferenceOptions,
  detectComposerTrigger,
  filterComposerOptions,
} from "./composer-options";

const THESIS = {
  hypotheses: [{ id: "h1", title: "CUDA 迁移成本持续", threshold: "毛利率 > 70%" }],
  catalysts: [
    { id: "c1", title: "Q3 财报", status: "upcoming" },
    { id: "c2", title: "已过事件", status: "passed" },
  ],
} as unknown as ThesisDetail;

test("opens commands with a slash or the Chinese IME enumeration comma, only at the start", () => {
  assert.deepEqual(detectComposerTrigger("/反", 2), { kind: "command", start: 0, query: "反" });
  assert.equal(detectComposerTrigger("、", 1)?.kind, "command");
  assert.equal(detectComposerTrigger("毛利率/净利率", 7), null);
});

test("replaces only the @ token around the caret", () => {
  const value = "对照 @CUDA 再算一遍";
  const trigger = detectComposerTrigger(value, 8);
  assert.ok(trigger);
  assert.equal(trigger.start, 3);
  const [option] = filterComposerOptions(trigger, buildReferenceOptions(THESIS, []));
  assert.ok(option);
  assert.equal(
    applyComposerOption(value, 8, trigger, option),
    "对照 「H1 CUDA 迁移成本持续（毛利率 > 70%）」 再算一遍",
  );
});

test("offers upcoming catalysts but never past ones", () => {
  const labels = buildReferenceOptions(THESIS, []).map((o) => o.label);
  assert.ok(labels.includes("Q3 财报"));
  assert.ok(!labels.includes("已过事件"));
});

test("only answered exchanges reach the model as history, newest three", () => {
  const exchange = (id: number, status: AskExchange["status"]): AskExchange => ({
    id,
    question: `问题 ${id}`,
    status,
    response:
      status === "answered"
        ? { answer: `回答 ${id}`, citations: [], engine: "grounded-local" }
        : null,
    error: null,
  });
  const history = buildAskHistory([
    exchange(1, "answered"),
    exchange(2, "failed"),
    exchange(3, "answered"),
    exchange(4, "cancelled"),
    exchange(5, "answered"),
    exchange(6, "answered"),
  ]);
  assert.deepEqual(
    history.map((t) => t.question),
    ["问题 3", "问题 5", "问题 6"],
  );
});

test("excludes restricted titles and local-only answers before any client truncation", () => {
  const hidden = {
    id: "hidden",
    periodLabel: "2026 Q1",
    title: "confidential title",
    content: `${INTAKE_LOCAL_ONLY_MARKER}\nconfidential data`,
  } as ResearchNote;
  const visible = { ...hidden, id: "visible", title: "public", content: "allowed" };
  const refs = buildReferenceOptions(THESIS, [hidden, visible]);
  assert.ok(refs.some((r) => r.id === "visible"));
  assert.ok(!refs.some((r) => r.id === "hidden"));
  const answer = {
    engine: "grounded-local" as const,
    answer: "a".repeat(1700),
    citations: ["source"],
  };
  const exchange = { id: 0, error: null, question: "财报", status: "answered" as const };
  const history = buildAskHistory([
    { ...exchange, response: { ...answer, localOnly: true } },
    { ...exchange, response: { ...answer, answer: answer.answer + INTAKE_LOCAL_ONLY_MARKER } },
  ]);
  assert.deepEqual(history, []);
});
