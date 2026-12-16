import { describe, expect, it } from "vitest";
import { verifyGuidanceQuoteAnchor } from "../guidance/quote-anchor";
import { planBilingualQuery } from "../retrieval/query-plan";
import { annualComparison, hasUnsupportedAmount } from "./amount-guards";
import { verifyGroundedClaims } from "./claim-verifier";
import { splitAnswerIntoClaims } from "./sentence-claims";

describe("R4 Strict Claim Verifier, Bilingual Retrieval Plan & R3 Quote Anchor", () => {
  it("returns groundingRatePct: null for 0 claims (never 100%)", () => {
    const rep = verifyGroundedClaims({ claims: [], chunkMap: new Map() });
    expect(rep.groundingRatePct).toBeNull();
    expect(rep.totalClaims).toBe(0);
  });

  it("rejects cross-period mismatch (FY2023 vs FY2024) and irrelevant citations", () => {
    const chunkMap = new Map([
      ["c1", "In FY2024, NVIDIA total revenue reached $60.9B with gross margin of 72.7%."],
      ["c_irrel", "Our corporate headquarters lease in Santa Clara expires in 2032."],
    ]);
    const periodMismatch = verifyGroundedClaims({
      claims: [{ text: "FY2023 营收达到 $60.9B。", citations: ["c1"] }],
      chunkMap,
    });
    expect(periodMismatch.results[0]?.status).toBe("unverified");
    expect(periodMismatch.results[0]?.issues.some((i) => i.includes("期间"))).toBe(true);

    const irrelevant = verifyGroundedClaims({
      claims: [{ text: "数据中心需求推动出口管制风险上升。", citations: ["c_irrel"] }],
      chunkMap,
    });
    expect(irrelevant.results[0]?.status).toBe("unverified");
    expect(irrelevant.results[0]?.issues.some((i) => i.includes("不相关"))).toBe(true);

    const multiIrrelevant = verifyGroundedClaims({
      claims: [{ text: "毛利率下滑 3pct 对安全买点的影响。", citations: ["c1", "c_irrel"] }],
      chunkMap,
    });
    expect(multiIrrelevant.results[0]?.issues.filter((i) => i === "引用与论述不相关")).toHaveLength(
      1,
    );
  });

  it("parses Chinese 亿/万/bps units and blocks untagged global fact pool bypass", () => {
    const chunkMap = new Map([
      ["c1", "FY2025 revenue was $130.5B and gross margin expanded 50 bps."],
    ]);
    const cnMatch = verifyGroundedClaims({
      claims: [{ text: "FY2025 营收达到 1305 亿美元，毛利率扩大 50 bps。", citations: ["c1"] }],
      chunkMap,
    });
    expect(cnMatch.results[0]?.status).toBe("verified");

    const bypass = verifyGroundedClaims({
      claims: [{ text: "FY2025 营收达到 $999B。", citations: ["c1"] }],
      knownFactValues: [999e9],
      chunkMap,
    });
    expect(bypass.results[0]?.status).toBe("unverified");
  });

  it("builds bilingual FTS query plan and verifies verbatim quote anchors", () => {
    const plan = planBilingualQuery("毛利率和资本开支趋势");
    expect(plan.englishTerms.some((t) => t.includes("gross margin"))).toBe(true);
    expect(plan.englishTerms.some((t) => t.includes("capital expenditure"))).toBe(true);
    expect(plan.tsQuery).toContain("OR");

    const source =
      "Management expects Q3 revenue of $32.5 billion plus or minus 2% and GAAP gross margin of 74.4%.";
    expect(
      verifyGuidanceQuoteAnchor(source, {
        metric: "revenue",
        basis: "gaap",
        quote: "Management expects Q3 revenue of $32.5 billion plus or minus 2%",
      }).ok,
    ).toBe(true);
    expect(
      verifyGuidanceQuoteAnchor(source, {
        metric: "revenue",
        basis: "gaap",
        quote: "Management expects Q3 revenue of $99.9 billion next quarter",
      }).ok,
    ).toBe(false);
  });

  it("splits an answer into per-sentence claims so the unverified one is pinned to its sentence", () => {
    const evidence = new Map([
      ["rev", "FY2025 data center revenue reached $115.2B with gross margin of 75.2%."],
      ["hq", "Our corporate headquarters lease in Santa Clara expires in 2032."],
    ]);
    const answer =
      "FY2025 data center revenue was $115.2B. 需要持续跟踪出口管制。\nFY2025 gross margin reached 99.5%！";
    const claims = splitAnswerIntoClaims(answer, ["rev", "hq"], evidence);
    expect(claims.map((c) => c.text)).toEqual([
      "FY2025 data center revenue was $115.2B.",
      "FY2025 gross margin reached 99.5%！",
    ]);
    expect(claims[0]?.citations).toEqual(["rev"]);

    const report = verifyGroundedClaims({ claims, chunkMap: evidence });
    expect(report.results.map((r) => r.status)).toEqual(["verified", "unverified"]);
    expect(report.results[1]?.issues.some((i) => i.includes("99.5%"))).toBe(true);
  });

  it("keeps every citation on a numeric sentence no evidence relates to, so the mismatch is reported", () => {
    const evidence = new Map([["hq", "Our corporate headquarters lease expires in 2032."]]);
    const [claim] = splitAnswerIntoClaims("毛利率提升 3 个百分点。", ["hq", "ghost"], evidence);
    expect(claim?.citations).toEqual(["hq", "ghost"]);
    const report = verifyGroundedClaims({ claims: claim ? [claim] : [], chunkMap: evidence });
    expect(report.results[0]?.issues.some((i) => i.includes("ghost"))).toBe(true);
  });

  it("P2-3: parses parenthesized accounting losses and percentage points without sign blindness", () => {
    const chunkMap = new Map([
      [
        "c_loss",
        "FY2025 operating income was ($1.2B) and gross margin fell 0.5 percentage points.",
      ],
    ]);
    const falsePositive = verifyGroundedClaims({
      claims: [{ text: "FY2025 营业利润达到 $1.2B。", citations: ["c_loss"] }],
      chunkMap,
    });
    expect(falsePositive.results[0]?.status).toBe("unverified");

    const trueNegative = verifyGroundedClaims({
      claims: [
        { text: "FY2025 营业利润为 -$1.2B，毛利率下降 0.5 个百分点。", citations: ["c_loss"] },
      ],
      chunkMap,
    });
    expect(trueNegative.results[0]?.status).toBe("verified");
  });
});

it("rejects annual vs quarterly swaps and binds each figure to its own year", () => {
  const chunkMap = new Map([["a", "FY2024 gross margin was 72%. FY2025 gross margin was 68%."]]);
  const claims = [
    "FY2024 Q2 gross margin was 72%.",
    "FY2024 gross margin was 68%.",
    "FY2025 gross margin was 68%.",
  ].map((text) => ({ text, citations: ["a"] }));
  expect(verifyGroundedClaims({ claims, chunkMap }).results.map((r) => r.status)).toEqual([
    "unverified",
    "unverified",
    "verified",
  ]);
});

it("keeps currency values near calendar years and full-width percentages", () => {
  const chunkMap = new Map([["a", "FY2025 gross margin was 72% and share price was $100."]]);
  const claims = ["FY2025 gross margin was 72％.", "FY2025 share price was $2025."].map((text) => ({
    text,
    citations: ["a"],
  }));
  expect(verifyGroundedClaims({ claims, chunkMap }).results.map((r) => r.status)).toEqual([
    "verified",
    "unverified",
  ]);
});

it.each([
  ["FY2025 GAAP revenue was $12B.", "FY2025 GAAP revenue was €12B.", "unverified"],
  ["FY2025 GAAP revenue was $12B.", "FY2025 GAAP 营收为 120 亿美元。", "verified"],
  ["FY2025 GAAP revenue was HK$12B.", "FY2025 GAAP revenue was $12B.", "unverified"],
  ["FY2025 GAAP revenue was $12B.", "FY2025 GAAP 营收为 120 亿人民币。", "unverified"],
  ["FY2025 non-GAAP EPS was $1.25.", "FY2025 GAAP EPS was $1.25.", "unverified"],
  ["FY2025 GAAP EPS was $1.25.", "FY2025 GAAP EPS was $1.27.", "unverified"],
  ["FY2025 gross margin rose 50 bps.", "FY2025 gross margin rose 0.5%.", "unverified"],
  ["FY2025 gross margin rose 50 bps.", "FY2025 毛利率提升 0.5 个百分点。", "verified"],
  ["FY2025 gross margin was -0.1%.", "FY2025 gross margin was 0.1%.", "unverified"],
  ["Gross margin was 10%.", "FY2025 gross margin was 10%.", "unverified"],
  ["FY2025 gross margin was 10%.", "FY2025 gross margin was 10.2%.", "unverified"],
  ["Q1 gross margin was 10%, Q2 gross margin was 20%.", "Q2 gross margin was 10%.", "unverified"],
])("checks financial dimensions for %s against %s", (source, text, expected) => {
  const report = verifyGroundedClaims({
    claims: [{ text, citations: ["f"] }],
    chunkMap: new Map([["f", source]]),
  });
  expect(report.results[0]?.status).toBe(expected);
});

it("computes period changes only for comparable annual disclosures", () => {
  const text = "Revenue increased from $5 billion in fiscal 2022 to $8 billion in fiscal 2024.";
  expect(annualComparison(text)).toContain("60%");
  expect(annualComparison(text.replace("5 billion", "5 million"))).toBeNull();
  expect(annualComparison(text.replace("2022", "2025"))).toBeNull();
  expect(annualComparison(text.replace("$5", "$0"))).toBeNull();
  expect(
    annualComparison(
      "Diluted earnings per share fell from $4 in fiscal 2022 to $3 in fiscal 2023.",
    ),
  ).toContain("-25%");
});

it("rejects a tenfold magnitude error even if the correct amount is also quoted", () => {
  const source = ["Revenue was $6.25 billion."];
  expect(hasUnsupportedAmount("营收为 6.25 亿美元（$6.25 billion）", source)).toBe(true);
  expect(hasUnsupportedAmount("营收为 62.5 亿美元", source)).toBe(false);
  expect(hasUnsupportedAmount("营收为 62.5 亿港元", source)).toBe(true);
});

it("binds trailing fiscal periods and spelled-out quarters to their own figure", () => {
  const source = "Revenue increased from $5 billion in fiscal 2022 to $8 billion in fiscal 2024.";
  const quarterly = "Revenue was $2 billion in the second quarter of fiscal 2024.";
  const claims = [
    ["FY2024 revenue was $8 billion.", source],
    ["FY2022 revenue was $8 billion.", source],
    ["FY2022 revenue was $5 billion.", source],
    ["FY2024 revenue was $2 billion.", quarterly],
    ["FY2024 Q2 revenue was $2 billion.", quarterly],
  ];
  expect(
    claims.map(
      ([text, chunk]) =>
        verifyGroundedClaims({
          claims: [{ text: text ?? "", citations: ["f"] }],
          chunkMap: new Map([["f", chunk ?? ""]]),
        }).results[0]?.status,
    ),
  ).toEqual(["verified", "unverified", "verified", "unverified", "verified"]);
});

it("matches equal amounts across billion and 亿 despite floating-point rounding", () => {
  const report = verifyGroundedClaims({
    claims: [{ text: "FY2025 营收为 10.7 亿美元。", citations: ["f"] }],
    chunkMap: new Map([["f", "FY2025 revenue was $1.07 billion."]]),
  });
  expect(report.results[0]?.status).toBe("verified");
  expect(hasUnsupportedAmount("营收为 20.1 亿美元", ["Revenue was $2.01 billion."])).toBe(false);
});

it("reads accounting negatives whose unit follows the closing parenthesis", () => {
  const source = ["Net loss was $(120) million in fiscal 2024; revenue was $6.25 billion."];
  expect(hasUnsupportedAmount("FY2024 净亏损 -1.2 亿美元", source)).toBe(false);
  const margin = verifyGroundedClaims({
    claims: [{ text: "FY2024 operating margin was -3.2%.", citations: ["f"] }],
    chunkMap: new Map([["f", "FY2024 operating margin was (3.2)%."]]),
  });
  expect(margin.results[0]?.status).toBe("verified");
});

it("rejects magnitude errors written without a currency or with 元", () => {
  const source = ["Revenue was $6.25 billion."];
  expect(hasUnsupportedAmount("营收为 6.25 亿", source)).toBe(true);
  expect(hasUnsupportedAmount("营收为 62.5 亿元", source)).toBe(true);
  expect(hasUnsupportedAmount("营收为 6.25B", source)).toBe(true);
});

it("keeps bracketed translation glosses positive and ignores bracketed years", () => {
  const source = ["Revenue was $6.25 billion in fiscal 2024."];
  expect(hasUnsupportedAmount("FY2024 营收 62.5 亿美元 ($6.25 billion)", source)).toBe(false);
  expect(hasUnsupportedAmount("FY2024 营收 62.5 亿美元 ($6.25 billion) (2024)", source)).toBe(
    false,
  );
  expect(hasUnsupportedAmount("FY2024 营业利润为 ($6.25 billion)", source)).toBe(true);
});

it("catches plain-year mismatches, Non-GAAP basis laundering, spaced USD suffixes, and Chinese bigrams", () => {
  const crossYear = verifyGroundedClaims({
    claims: [{ text: "2024年营收达到 $60.9B。", citations: ["f"] }],
    chunkMap: new Map([["f", "In 2025, total revenue reached $60.9B."]]),
  });
  expect(crossYear.results[0]?.status).toBe("unverified");

  const nonGaapLaunder = verifyGroundedClaims({
    claims: [{ text: "FY2025 EPS was $1.25.", citations: ["f"] }],
    chunkMap: new Map([["f", "FY2025 non-GAAP EPS was $1.25."]]),
  });
  expect(nonGaapLaunder.results[0]?.status).toBe("unverified");

  const spacedUsd = verifyGroundedClaims({
    claims: [{ text: "FY2025 revenue was 120 million USD.", citations: ["f"] }],
    chunkMap: new Map([["f", "FY2025 revenue was $120 million."]]),
  });
  expect(spacedUsd.results[0]?.status).toBe("verified");

  const cnBigrams = verifyGroundedClaims({
    claims: [{ text: "FY2025 晶圆代工良率维持在 92.5%。", citations: ["f"] }],
    chunkMap: new Map([["f", "FY2025 先进制程晶圆代工良率实测为 92.5%。"]]),
  });
  expect(cnBigrams.results[0]?.status).toBe("verified");

  const qPlan = planBilingualQuery("Q3 2025 gross margin");
  expect(qPlan.periods).toEqual([{ fiscalYear: 2025, fiscalPeriod: "Q3" }]);
});
