import { getStaticSampleDossier } from "@kanon/core";
import { expect, it } from "vitest";
import { verifyGroundedClaims } from "../../verification";
import {
  hypothesisChecklistFact,
  marginWhatIfFact,
  reverseDcfGrowthLine,
} from "./local-answer-facts";

const nvda = getStaticSampleDossier("nvda");
const mu = getStaticSampleDossier("mu");
if (!nvda || !mu) throw new Error("Missing sample dossiers");

it("lists hypothesis thresholds only for checklist questions", () => {
  expect(hypothesisChecklistFact("下一季需要核对哪些指标？", nvda.thesis)).toContain("H1「");
  expect(
    hypothesisChecklistFact("如果毛利率低 3 个百分点，基于什么假设？", nvda.thesis),
  ).toBeNull();
});

it("runs a signed margin sensitivity and labels it as a sensitivity", () => {
  const down = marginWhatIfFact("毛利率下降 3 个百分点会怎样", nvda.thesis, nvda.secSnapshot);
  const up = marginWhatIfFact("毛利率提升 2pct 的影响", nvda.thesis, nvda.secSnapshot);
  expect(down).toContain("下降 3 个百分点");
  expect(down).toContain("不是新的目标价");
  expect(up).toContain("提升 2 个百分点");
  expect(marginWhatIfFact("毛利率趋势如何", nvda.thesis, nvda.secSnapshot)).toBeNull();
});

it("reports missing inputs instead of estimating", () => {
  expect(marginWhatIfFact("毛利率下降 3 个百分点", mu.thesis, mu.secSnapshot)).toContain("不可用");
  expect(reverseDcfGrowthLine(mu.thesis, mu.secSnapshot)).toContain("暂未测算");
  expect(reverseDcfGrowthLine(nvda.thesis, nvda.secSnapshot)).toContain("历史减隐含");
});

it("inherits the metric from the prior question for numeric follow-ups", () => {
  const prior = "毛利率下降 3 个百分点会怎样";
  const followUp = marginWhatIfFact("那下降 5 个百分点呢？", nvda.thesis, nvda.secSnapshot, prior);
  expect(followUp).toContain("下降 5 个百分点");
  expect(marginWhatIfFact("那下降 5 个百分点呢？", nvda.thesis, nvda.secSnapshot)).toBeNull();
});

it("measures the last shift mentioned when a question chains two scenarios", () => {
  const chained = "如果毛利率下降 3 个百分点，FCFF 估值会怎么变？那下降 5 个百分点呢？";
  expect(marginWhatIfFact(chained, nvda.thesis, nvda.secSnapshot)).toContain("下降 5 个百分点");
});

it("phrases the shift so a natural-language answer about it passes grounding", () => {
  const fact = marginWhatIfFact("毛利率下降 5 个百分点会怎样", nvda.thesis, nvda.secSnapshot) ?? "";
  const [, from, to, deltaPct] =
    /基期 ([\d.]+)% → ([\d.]+)%.*?每股价值相对变动 (-?[\d.]+)%/.exec(fact) ?? [];
  const claim = `毛利率下降 5 个百分点：按全额传导至 EBIT 利润率的测算口径（基期 ${from}% → ${to}%），其余 FCFF 默认假设不变，每股价值相对变动 ${deltaPct}%。`;
  const report = verifyGroundedClaims({
    claims: [{ text: claim, citations: ["fcff"] }],
    chunkMap: new Map([["fcff", fact]]),
  });
  expect(report.results.flatMap((r) => r.issues)).toEqual([]);
});
