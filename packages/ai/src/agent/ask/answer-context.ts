import {
  ASK_EXCERPT_LIMIT,
  analyzeSecForensics,
  describeUnsetScenarios,
  formatFixedOrMissing,
  formatPct,
  type ImpliedExpectations,
  type ThesisDetail,
  tickerPricePrefix,
} from "@kanon/core";
import { financialSource } from "../../research-review";
import { annualComparison } from "../../verification";
import { computeIcExpectations } from "../deterministic-tools";
import { type AskInput, collectEvidence, questionFacts } from "./ask-evidence";
import { answerFilingChanges } from "./filing-changes";
import { type FinancialAnswer, financialAnswer } from "./financial-question";
import { reverseDcfGrowthLine } from "./local-answer-facts";
import { holdingsBoundary, researchScope, reviewFacts } from "./research-scope";

function addComparisonValues(evidence: Map<string, string>, citation: string, values: string) {
  let part = 1;
  let text = "";
  function append() {
    const label = part === 1 ? "两期数值" : `两期数值（续 ${part}）`;
    evidence.set(`${label} · ${citation}`, text);
    part += 1;
    text = "";
  }
  for (const line of values.split("\n")) {
    if (text && text.length + line.length + 1 > ASK_EXCERPT_LIMIT) append();
    text = text ? `${text}\n${line}` : line.slice(0, ASK_EXCERPT_LIMIT);
  }
  if (text) append();
}

function comparisonContext(
  answer: FinancialAnswer,
  excerpts: Map<string, string>,
  links: Map<string, string>,
) {
  const { citation, text, values, comparison } = answer;
  const evidence = new Map([[citation, text]]);
  if (values) addComparisonValues(evidence, citation, values);
  if (answer.passageId) evidence.set(answer.passageId, excerpts.get(answer.passageId) ?? "");
  const localCitations = [...evidence.keys()];
  for (const [key, value] of excerpts)
    if (evidence.size < 8 && !evidence.has(key)) evidence.set(key, value);
  return { answer: text, evidence, localCitations, comparison, links };
}

function scenarioFact(
  thesis: ThesisDetail,
  exp: ImpliedExpectations,
  growth: string,
  priceEvidence?: AskInput["priceEvidence"],
): string {
  const { bear, base, bull } = thesis.valuation;
  const cur = tickerPricePrefix(thesis.ticker);
  const price = `${thesis.companyName} (${thesis.ticker}) ${priceEvidence?.label ?? "档案参考价"} ${cur}${thesis.currentPrice.toFixed(2)}`;
  const unset = describeUnsetScenarios(thesis.valuation);
  if (unset) return `${price}，三情景目标价、安全买点与安全边际：${unset}。`;
  return `${price}，悲观目标 ${cur}${bear.targetPrice.toFixed(1)}，中性目标 ${cur}${base.targetPrice.toFixed(1)}，乐观目标 ${cur}${bull.targetPrice.toFixed(1)}（15% 年化安全买点 ${formatFixedOrMissing(exp.hurdleEntry15, 1, cur)}，安全边际 ${formatPct(exp.marginOfSafetyPct)}，${growth}）。`;
}

function addForensics(facts: Map<string, string>, { thesis, secSnapshot }: AskInput) {
  const forensics = analyzeSecForensics(secSnapshot?.annuals ?? [], secSnapshot?.quarterlies ?? []);
  if (forensics)
    facts.set(
      `${financialSource(secSnapshot)} ${forensics.latestFiscalYear} 财务法证`,
      `${financialSource(secSnapshot)}法证评分 ${forensics.forensicScore}/100（ROIC ${formatPct(forensics.roicPct)}，SBC/OCF ${formatPct(forensics.sbcPctOfOcf)}）。`,
    );
  else
    facts.set(
      `${thesis.ticker} · 法证数据缺口`,
      "暂缺多年度 SEC 财报数据，无法核验年度法证指标。请先同步财报。",
    );
}

function askFacts(p: AskInput, excerpts: Map<string, string>) {
  const { secSnapshot, thesis } = p;
  const annuals = secSnapshot?.annuals ?? [];
  const { exp } = computeIcExpectations(thesis, secSnapshot);
  const growth = reverseDcfGrowthLine(thesis, secSnapshot);
  const facts = questionFacts(p);
  const { valuation, forensics: wantsForensics, gap } = researchScope(p.question);
  for (const [id, value] of reviewFacts(p)) facts.set(id, value);
  if (excerpts.size && !secSnapshot && !valuation && growth.includes("暂未测算"))
    facts.set(`${thesis.ticker} 数据缺口`, `暂缺结构化财务快照。${growth}。`);
  if (valuation && ![...facts.keys()].some((id) => id.endsWith("· FCFF")))
    facts.set(
      `${thesis.ticker} 三情景估值与 Reverse-DCF`,
      scenarioFact(thesis, exp, growth, p.priceEvidence),
    );
  if (wantsForensics || (valuation && /隐含|DCF|impli/i.test(p.question) && annuals.length))
    addForensics(facts, p);
  if (!facts.size && !excerpts.size) facts.set(`${thesis.ticker} · 检索范围`, gap);
  return new Map(
    [...facts].slice(0, 6).map(([id, text]) => [id, text.slice(0, ASK_EXCERPT_LIMIT)] as const),
  );
}

export function buildAskContext(p: AskInput) {
  const boundary = holdingsBoundary(p.question);
  if (boundary) return comparisonContext(boundary, new Map(), new Map());
  const filing = answerFilingChanges(p.question, p.redline);
  if (filing) return filing;
  const { excerpts, links } = collectEvidence(p);
  const { secSnapshot } = p;
  const comparison = financialAnswer(p.question, secSnapshot, p.history, excerpts);
  if (comparison) return comparisonContext(comparison, excerpts, links);
  const facts = askFacts(p, excerpts);
  for (const [id, text] of [...excerpts].slice(0, 3)) {
    if (facts.size >= 6) break;
    const comparison = annualComparison(text, p.question);
    if (!comparison) continue;
    facts.set(`区间变化 · ${id}`, comparison);
    break;
  }
  const evidence = new Map([...facts, ...[...excerpts].slice(0, 8 - facts.size)]);
  const lines = [...excerpts]
    .slice(0, Math.max(0, 6 - facts.size))
    .map(([id, text]) => `• [${id}] ${text.slice(0, 180)}${text.length > 180 ? "…" : ""}`);
  const answer =
    [...facts.values()].join("\n") +
    (lines.length ? `\n\n相关资料摘录：\n${lines.join("\n")}` : "");
  return {
    links,
    comparison: undefined,
    answer: answer.trim(),
    evidence,
    localCitations: [
      ...facts.keys(),
      ...[...excerpts.keys()].slice(0, Math.max(0, 6 - facts.size)),
    ],
  };
}
