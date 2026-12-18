import assert from "node:assert/strict";
import test from "node:test";
import { appendFalsificationEvidence } from "./hypothesis-helpers";

test("falsification evidence is appended to the note with its date", () => {
  assert.equal(
    appendFalsificationEvidence("", "  Q3 毛利率 41% ", "2026-12-18"),
    "[证伪预警 2026-12-18] Q3 毛利率 41%",
  );
  assert.equal(
    appendFalsificationEvidence("已有笔记\n", "库存周转恶化", "2026-12-18"),
    "已有笔记\n[证伪预警 2026-12-18] 库存周转恶化",
  );
});
