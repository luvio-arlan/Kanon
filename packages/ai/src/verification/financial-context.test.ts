import { expect, it } from "vitest";
import { isProposalGrounded, verifyBriefingGrounding } from "../agent/proposal-grounding";
import { hasUnsupportedAmount } from "./amount-guards";
import { verifyGroundedClaims } from "./claim-verifier";
import { extractCnAndEnNumbers } from "./cn-number-units";
import { splitAnswerIntoClaims } from "./sentence-claims";

it("checks a committee note with distinct ROIC, SBC and margin references without carrying adjacent concepts", () => {
  const report = verifyBriefingGrounding({
    synth: {
      verdict: "",
      bullSynthesis: "T1 法证79分、ROIC 95.8%、SBC/OCF 6.2%。",
      bearCritique: "",
      accountingCheck: "",
    },
    sources: new Map([
      [
        "T1",
        { citation: "财务法证", finding: "法证 79分，ROIC 95.8%，Sloan 应计 1.2%，SBC/OCF 6.2%。" },
      ],
    ]),
  });
  expect(report.results.flatMap((r) => r.issues)).toEqual([]);
});
it("does not mistake split-adjusted share counts for non-GAAP EPS", () => {
  const source =
    "Diluted EPS rose from $2.9725 split-adjusted in fiscal 2019 to $3.28 in fiscal 2020.";
  expect(hasUnsupportedAmount("稀释 EPS 从 $2.9725 增至 $3.28，已调整拆股。", [source])).toBe(
    false,
  );
  expect(hasUnsupportedAmount("稀释 EPS 为 $3.28。", ["Adjusted diluted EPS is $3.28."])).toBe(
    true,
  );
});
it("binds both components of an explicit revenue share to their common fiscal year", () => {
  const c =
    "Data Center segment revenue reached $115.19 billion out of total consolidated revenue of $130.50 billion in fiscal 2025, representing 88.3% of total revenue.";
  const report = verifyGroundedClaims({
    claims: [2025, 2024].map((y) => ({
      text: `FY${y} 数据中心收入为 $115.19 billion，总营收 $130.50 billion，披露占比 88.3%。`,
      citations: ["c"],
    })),
    chunkMap: new Map([["c", c]]),
  });
  expect(report.results.map((r) => r.status)).toEqual(["verified", "unverified"]);
});

it.each([
  [
    "FY2026 Q2（2025-07-27）营收 10 USD → FY2027 Q2（2026-07-26）营收 15 USD",
    "FY2026 Q2（2025-07-27）至 FY2027 Q2（2026-07-26）营收从 10 USD 增至 15 USD。",
    "verified",
  ],
  [
    "FY2026 Q2（2025-07-27）营收 10 USD → FY2027 Q2（2026-07-26）营收 15 USD",
    "FY2026 Q2 → FY2027 Q2 营收 15 USD → 10 USD。",
    "unverified",
  ],
  ["CY2026 Q2 营收 10 USD", "FY2026 Q2 营收 10 USD。", "unverified"],
  ["CY2026 Q2 营收 10 USD", "CY2025 Q2 营收 10 USD。", "unverified"],
  [
    "GAAP 毛利率 70%，应收账款周转天数 <60 天",
    "GAAP 毛利率 ≥70%，应收账款周转天数 <60 天。",
    "verified",
  ],
  [
    "GAAP 毛利率 70%，应收账款周转天数 <60 天",
    "GAAP 毛利率 ≥70%，存货周转天数 <60 天。",
    "unverified",
  ],
  [
    "假设全额传导至 EBIT 利润率（基期 60.4% → 57.4%）",
    "基期毛利率由 60.4% → 57.4%。",
    "unverified",
  ],
  ["假设全额传导至 EBIT 利润率（基期 60.4% → 57.4%）", "运营利润率由 60.4% → 57.4%。", "verified"],
  ["假设每股价值相对变动 -4.9%", "每股价值相对变动 -4.9%。", "verified"],
  ["营收 32 USD，经营现金流 12 USD", "经营现金流 32 USD。", "unverified"],
  ["营收 32 USD，经营现金流 12 USD", "营收 32 USD，经营现金流 12 USD。", "verified"],
  ["净利润 +2.3%", "净利润 +2.3%（对比两期）。", "verified"],
  ["Non-GAAP EPS $3.28，GAAP EPS $2.78。", "GAAP EPS $3.28。", "unverified"],
  ["ROIC 95.8%，SBC/OCF 6.2%。", "ROIC 6.2%。", "unverified"],
] as const)("checks concept and period binding for %s vs %s", (chunk, text, expected) => {
  const report = verifyGroundedClaims({
    claims: [{ text, citations: ["f"] }],
    chunkMap: new Map([["f", chunk]]),
  });
  expect(report.results[0]?.status).toEqual(expected);
});

it("keeps standalone amounts distinct from form identifiers and ISO dates", () => {
  expect(
    extractCnAndEnNumbers("Form 13F 于 2026-12-24 披露，净亏损 -24 USD，毛利率 -12%。").map(
      (n) => n.value,
    ),
  ).toEqual([-24, -12]);
});
it("requires proposed numbers to match the financial concept in their own citation", () => {
  const draft = {
    id: "test",
    target: "key_debate" as const,
    title: "需要复查指标",
    rationale: "对照原文校验",
    content: "净利润达到 98 USD。",
    citation: "T1",
  };
  expect(isProposalGrounded(draft, "营收 98 USD，净利润 15 USD。")).toBe(false);
  expect(isProposalGrounded(draft, "营收 198 USD，净利润 98 USD。")).toBe(true);
});
it("checks an asserted snapshot date separately from amounts", () => {
  const chunkMap = new Map([["c", "快照日期 2026-12-24，FY2026 营收 12 USD。"]]);
  const claims = ["24", "23"].map((day) => ({
    text: `快照日期 2026-12-${day}。`,
    citations: ["c"],
  }));
  expect(verifyGroundedClaims({ claims, chunkMap }).results.map((r) => r.status)).toEqual([
    "verified",
    "unverified",
  ]);
});

it("distinguishes dossier time horizons from periods, stock counts and arbitrary scalars", () => {
  const sources = new Map([
    [
      "D0",
      {
        citation: "研究档案",
        finding: "档案参考价 $760.19 | 周期 3Y\n三情景：中性 $950.0 (CAGR 7.7%)",
      },
    ],
  ]);
  for (const [horizon, ok] of [
    ["3 年", true],
    ["2 年", false],
    ["3 天", false],
    ["3 股", false],
  ] as const) {
    const report = verifyBriefingGrounding({
      synth: {
        verdict: `${horizon}中性情景 $950.0，年化 7.7%。`,
        bullSynthesis: "",
        bearCritique: "",
        accountingCheck: "",
      },
      sources,
    });
    expect(report.results[0]?.status === "verified").toBe(ok);
  }
});
it("does not silently replace a wrong or nonexistent explicit tool reference", () => {
  const sources = new Map([
    ["T1", { citation: "财务", finding: "FY2026 毛利率 70%。" }],
    ["T2", { citation: "财务", finding: "FY2026 毛利率 73%。" }],
  ]);
  for (const [citation, ok] of [
    ["T1", true],
    ["T2", false],
    ["T19", false],
  ] as const) {
    const report = verifyBriefingGrounding({
      synth: {
        verdict: `${citation} FY2026 毛利率 70%。`,
        bullSynthesis: "",
        bearCritique: "",
        accountingCheck: "",
      },
      sources,
    });
    expect(report.results[0]?.status === "verified").toBe(ok);
  }
});
it("keeps an unsubstantiated accounting label blocked with actionable repair feedback", () => {
  const text = "单季毛利率 74.8% 能否推翻年报 GAAP 毛利率 71.1% 与 -390bps 变动？";
  const report = verifyGroundedClaims({
    claims: [{ text, citations: ["T3", "T16"] }],
    chunkMap: new Map([
      ["T3", "单季毛利率 74.8%。"],
      ["T16", "年报毛利率 71.1%，毛利率 -390bps。"],
    ]),
  });
  expect(report.verifiedClaims).toBe(0);
  expect(report.results[0]?.issues.join(" ")).toMatch(/GAAP.*口径/);
});
it("keeps known citation locators separate from the numeric content of an excerpt", () => {
  const id = "10-K (2026-03-01) · 风险因素 · ¶17";
  const evidence = new Map([[id, "数据中心需求持续超出供给，毛利率 74%。"]]);
  const excerpt = `[${id}] 数据中心需求持续超出供给。`;
  expect(splitAnswerIntoClaims(excerpt, [id], evidence)).toEqual([]);
  const claims = splitAnswerIntoClaims(`[${id}] 毛利率 74%。[毛利率 91%]`, [id], evidence);
  expect(verifyGroundedClaims({ claims, chunkMap: evidence }).results.map((r) => r.status)).toEqual(
    ["verified", "unverified"],
  );
  expect(splitAnswerIntoClaims(excerpt, [id], new Map())).toHaveLength(1);
});
