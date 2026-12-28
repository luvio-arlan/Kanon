import { diagnoseThesis, getStaticSampleDossier } from "@kanon/core";
import { expect, it } from "vitest";
import { thesisDiagnosisFinding } from "./diagnosis-tool";

const sample = getStaticSampleDossier("nvda");
if (!sample) throw new Error("Missing NVDA sample");
const { thesis } = sample;
const TODAY = "2026-12-27";

it("reports the same findings as the workbench, with source and next check", () => {
  const { findings } = diagnoseThesis({ thesis, secSnapshot: sample.secSnapshot, today: TODAY });
  const out = thesisDiagnosisFinding({ thesis, secSnapshot: sample.secSnapshot }, 20, TODAY);
  for (const f of findings) {
    expect(out.finding).toContain(f.title);
    expect(out.finding).toContain(f.nextCheck);
  }
  expect(out.citation).toContain(TODAY);
});

it("says a check did not run when filings are missing instead of calling it clear", () => {
  const out = thesisDiagnosisFinding({ thesis, secSnapshot: null }, 20, TODAY);
  expect(out.finding).toContain("缺少数据而未检查");
  expect(out.finding).toContain("会计 未检查");
});

it("states how many findings were left out by the limit", () => {
  const businessFilter = { ...thesis.businessFilter, variantPerception: "", preMortem: "" };
  const empty = { ...thesis, businessFilter, hypotheses: [], catalysts: [] };
  const out = thesisDiagnosisFinding({ thesis: empty, secSnapshot: null }, 1, TODAY);
  expect(out.finding).toMatch(/另有 \d+ 项未列出/);
});
