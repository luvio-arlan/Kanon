import { getStaticSampleDossier, INTAKE_LOCAL_ONLY_MARKER, type RedlineChange } from "@kanon/core";
import { expect, it } from "vitest";
import { askResearchIc } from "../ask-ic";

const sample = getStaticSampleDossier("nvda");
if (!sample) throw new Error("sample");
const current = {
  accession: "0000000001-26-000005",
  form: "10-K",
  fiscalYear: 2026,
  fiscalPeriod: "FY",
  filedAt: "2026-02-15",
  periodEnd: "2026-01-31",
  documentUrl: "https://www.sec.gov/Archives/edgar/data/1/report26.htm",
};
const previous = {
  ...current,
  accession: "0000000001-25-000004",
  fiscalYear: 2025,
  filedAt: "2025-02-12",
  periodEnd: "2025-01-31",
  documentUrl: "https://www.sec.gov/Archives/edgar/data/1/report25.htm",
};
const change: RedlineChange = {
  id: "one",
  section: "risk_factors",
  kind: "added_risk",
  severity: "warn",
  currentChunkId: "a",
  previousChunkId: null,
  similarity: null,
  tokens: [{ op: "ins", text: "Export controls may delay shipments." }],
  cues: [],
};
const removal: RedlineChange = {
  ...change,
  kind: "removed_risk",
  id: "two",
  currentChunkId: null,
  previousChunkId: "b",
  tokens: [{ op: "del", text: "A legacy supply constraint." }],
};
const redline = {
  current,
  previous,
  sectionCode: "risk_factors" as const,
  status: "ready",
  changes: [removal, change],
};
const question = "最新 10-K/Q 新增风险措辞是什么？";
const ask = {
  thesis: sample.thesis,
  secSnapshot: sample.secSnapshot,
  localOnly: true,
  question,
  redline,
};

it("answers the recommended risk change question from a cached matched pair with primary links", async () => {
  const result = await askResearchIc(ask);
  expect(result.answer).toContain("最近可比");
  expect(result.answer).toContain("Export controls");
  expect(result.answer).not.toContain("legacy");
  expect(result.answer).not.toContain("估值");
  expect(result.citations.join(" ")).toContain("2026-02-15");
  expect(result.citations.join(" ")).toContain("2025-02-12");
  expect(result.evidence?.map((row) => row.url)).toEqual(
    expect.arrayContaining([current.documentUrl, previous.documentUrl]),
  );
  expect(result.evidence?.map((row) => row.text).join(" ")).toContain("Export controls");
});

it("ties removals to the older filing without implying the risk was resolved", async () => {
  const result = await askResearchIc({ ...ask, question: "10-K 中删除了哪些风险因素？" });
  expect(result.answer).toContain("legacy");
  expect(result.answer).not.toContain("Export controls");
  expect(result.answer).toContain("不能据此认定风险已消失");
  expect(result.evidence?.find((e) => e.text.includes("legacy"))?.url).toBe(previous.documentUrl);
});

it("does not present the wrong section, reporting period, form or an unpaired hit as a change", async () => {
  const stale = [
    { redline: null },
    { question: "FY2025 年报新增风险措辞是什么？" },
    { question: "最新 10-Q 有哪些新增风险？" },
    { redline: { ...redline, sectionCode: "mda" as const } },
    { redline: { ...redline, previous: current } },
  ];
  for (const params of stale) {
    const result = await askResearchIc({
      ...ask,
      ...params,
      sourceText: "Export controls may delay shipments.",
    });
    expect(result.answer).toContain("缺少");
    expect(result.answer).not.toContain("Export controls");
    expect(result.answer).not.toContain("三情景");
  }
});
it("excludes restricted wording before slicing and refuses off-site links", async () => {
  const hidden = {
    ...change,
    tokens: [
      {
        op: "ins" as const,
        text: `Hidden export risks.${"more ".repeat(170)}${INTAKE_LOCAL_ONLY_MARKER}`,
      },
    ],
  };
  const result = await askResearchIc({
    ...ask,
    redline: {
      ...redline,
      changes: [hidden],
      current: { ...current, documentUrl: "https://example.org/bad" },
    },
  });
  expect(JSON.stringify(result)).not.toContain("Hidden export risks.");
  expect(JSON.stringify(result)).not.toContain("example.org");
});
