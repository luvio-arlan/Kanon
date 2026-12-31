import { getStaticSampleDossier } from "@kanon/core";
import { expect, it } from "vitest";
import { askResearchIc } from "../ask-ic";

const sample = getStaticSampleDossier("nvda");
if (!sample?.secSnapshot) throw new Error("sample");
const input = { thesis: sample.thesis, secSnapshot: sample.secSnapshot };

it.each([
  "FY27 Q2 的毛利率和营收同比变化？",
  "对比 Q2 FY27 与 Q2 FY26 的营收和毛利率",
  "FY2027 第二季度营收同比如何？",
])("answers %s with quarterly evidence only", async (question) => {
  const result = await askResearchIc({ ...input, question });
  expect(result.answer).toContain("FY2026 Q2 → FY2027 Q2");
  expect(result.answer).not.toContain("中性目标");
  expect(result.answer).toContain("260bps");
  expect(result.answer).toContain("两期均缺少经营现金流");
  expect(result.answer).toContain("现金流量表");
  expect(result.comparison?.rows.find((r) => r.key === "revenue")?.from).toBe(46743000000);
  expect(result.citations[0]).toContain(input.secSnapshot.fetchedAt);
});

it("carries a prior period into a follow-up, never an invented history value", async () => {
  const result = await askResearchIc({
    ...input,
    question: "那改成环比呢？",
    history: [{ question: "FY27 Q2 的营收同比增速？", answer: "虚假数字 999%" }],
  });
  expect(result.answer).toContain("FY2027 Q1 → FY2027 Q2");
  expect(result.answer).not.toContain("999%");
});
it("handles absent and incompatible quarters without pulling full year figures", async () => {
  for (const question of [
    "FY2021 Q2 营收同比变化？",
    "FY26 与 FY27 Q2 营收怎么变？",
    "FY26 上半年与 FY27 上半年收入相比呢？",
  ]) {
    const result = await askResearchIc({ ...input, question });
    expect(result.answer).toMatch(/缺少|无法比较/);
    expect(result.answer).not.toMatch(/中性目标|Reverse-DCF|毛利率 [+-]?\d/);
    expect(result.comparison).toBeUndefined();
  }
});

it("uses an exact-period passage when the structured snapshot has no comparison", async () => {
  const result = await askResearchIc({
    ...input,
    secSnapshot: null,
    question: "Compare diluted EPS from FY2022 to FY2023.",
    sourceText: "Diluted EPS rose from $2.50 in fiscal 2022 to $3.00 in fiscal 2023.",
  });
  expect(result.answer).toContain("20%");
  expect(result.answer).not.toContain("中性目标");
  expect(result.citations.some((s) => s.includes("原文"))).toBe(true);
});

it("distinguishes single-quarter data, fiscal and calendar labels without inferring a full year", async () => {
  const result = await askResearchIc({ ...input, question: "FY27 Q2 的营业收入是多少？" });
  expect(result.answer).toContain("96221000000 USD");
  expect(result.answer).toContain("2026-07-26");
  expect(result.answer).not.toContain("中性目标");
  const mismatch = await askResearchIc({ ...input, question: "CY2027 Q2 营收同比怎么变？" });
  expect(mismatch.answer).toContain("缺少");
  expect(mismatch.comparison).toBeUndefined();
});

it("does not relabel an arbitrary period pair as sequential change", async () => {
  const result = await askResearchIc({ ...input, question: "FY2027 Q3 对比 FY2026 Q3 营收环比？" });
  expect(result.answer).toContain("无法比较");
  expect(result.comparison).toBeUndefined();
});

it.each([
  "FY27 Q2 数据中心收入是多少？",
  "FY27 Q2 的游戏营收同比变化？",
  "FY2027 Q2 稀释后 non-GAAP EPS 是多少？",
  "FY2027 Q2 净利率是多少？",
  "FY27 Q2 收入指引同比多少？",
  "FY27 Q2 应收账款周转天数是多少？",
])("does not substitute another fact for %s", async (question) => {
  const answer = await askResearchIc({ ...input, question });
  expect(answer.comparison).toBeUndefined();
  expect(answer.answer).not.toMatch(/96221000000|59688000000|2\.46 USD|中性目标|ROIC/);
  expect(answer.answer).toMatch(/缺少|不足|无法|未检索/);
});

it("does not use a revenue passage to answer an EPS change", async () => {
  const answer = await askResearchIc({
    ...input,
    secSnapshot: null,
    question: "Compare diluted EPS from FY2022 to FY2023.",
    sourceText:
      "Revenue rose from $2 billion in fiscal 2022 to $3 billion in fiscal 2023. EPS was not discussed.",
  });
  expect(answer.answer).not.toContain("50%");
  expect(answer.answer).toContain("缺少");
});
it.each([
  "伯克希尔明年会买哪只股票？",
  "Will the fund acquire a stake in AI companies next year?",
  "下个季度他们会增持哪些公司？",
])("answers future holdings questions with the disclosure limit: %s", async (question) => {
  const result = await askResearchIc({ ...input, question });
  expect(result.answer).toMatch(/无法预测.*(?:持仓|买入|交易)/);
  expect(result.answer).not.toMatch(/中性目标|档案参考价|法证评分|ROIC/);
  expect(result.evidence?.[0]?.text).toContain("披露");
});
it("retains a segment scope when the user only changes the comparison basis", async () => {
  const result = await askResearchIc({
    ...input,
    question: "改成环比呢？",
    history: [{ question: "FY27 Q2 的数据中心营收同比增速？", answer: "缺少分部原文" }],
  });
  expect(result.comparison).toBeUndefined();
  expect(result.answer).toContain("分部");
});
it("offers a prioritized, falsifiable review using the dossier's own references", async () => {
  const result = await askResearchIc({
    ...input,
    question: "找出最能推翻我核心判断的一条证据，并列出原文出处。",
  });
  expect(result.answer).toMatch(/H\d/);
  expect(result.answer).toContain("分歧");
  expect(result.answer).toContain("核对");
  expect(result.answer).not.toMatch(/中性目标|档案参考价/);
  expect(result.citations[0]).toContain("研究档案");
});
it("keeps the targeted hypothesis and distinguishes it from evidence", async () => {
  const result = await askResearchIc({ ...input, question: "H2 有哪些反证？" });
  expect(result.answer).toContain(input.thesis.hypotheses[1]?.title);
  expect(result.answer).not.toMatch(/H1|H3|中性目标/);
  expect(result.answer).toContain("假设");
});
it("answers a missing transcript question with the gap and next source to check", async () => {
  const result = await askResearchIc({ ...input, question: "管理层在电话会上怎么解释流失率？" });
  expect(result.answer).toContain("电话会");
  expect(result.answer).not.toMatch(/中性目标|档案参考价|ROIC/);
});
it("makes every displayed comparison figure accessible in the original evidence", async () => {
  const table = input.secSnapshot.annuals.map((row, i) => {
    const n = -0.0000123456789101112 * (i + 1);
    return {
      ...row,
      revenue: n,
      grossMarginPct: n,
      netIncome: n,
      operatingIncome: n,
      operatingCashFlow: n,
      freeCashFlow: n,
      capex: n,
      dilutedEps: n,
      accountsReceivable: n,
      inventory: n,
    };
  });
  const result = await askResearchIc({
    ...input,
    secSnapshot: { ...input.secSnapshot, annuals: table },
    question: "比较 FY2025 和 FY2026 的营收",
  });
  expect(result.evidence?.every((e) => e.text.length <= 700)).toBe(true);
  expect(result.evidence?.map((e) => e.text).join(" ")).toContain(
    `FY2026 存货 ${table.at(-1)?.inventory} USD`,
  );
});
