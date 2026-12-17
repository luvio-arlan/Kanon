import { expect, it } from "vitest";
import { contextualAskQuery, formatAskHistory, isFollowUpQuestion } from "./ask-context";

const history = [{ question: "毛利率下降 3 个百分点会怎样", answer: "测算显示估值下修。" }];

it("treats a question as a follow-up only when there is history", () => {
  expect(isFollowUpQuestion("那 5 个百分点呢？")).toBe(false);
  expect(isFollowUpQuestion("那 5 个百分点呢？", history)).toBe(true);
  expect(
    isFollowUpQuestion("请完整分析数据中心业务的客户集中度风险与供应链约束的历史变化", history),
  ).toBe(false);
});

it("prepends the prior question to follow-up retrieval queries", () => {
  expect(contextualAskQuery("那 5 个百分点呢？", history)).toBe(
    "毛利率下降 3 个百分点会怎样 那 5 个百分点呢？",
  );
  expect(contextualAskQuery("那 5 个百分点呢？")).toBe("那 5 个百分点呢？");
});

it("wraps prior turns as untrusted context that is not evidence", () => {
  expect(formatAskHistory()).toBe("");
  const formatted = formatAskHistory(history);
  expect(formatted).toContain("不作为证据");
  expect(formatted).toContain("第 1 轮问：毛利率下降 3 个百分点会怎样");
});
