import { getStaticSampleDossier } from "@kanon/core";
import { expect, it } from "vitest";
import { INVESTIGATION_TOOLS, PIPELINE_TOOL_SEQUENCE, RESEARCH_TOOL_CATALOG } from "./catalog";

const sample = getStaticSampleDossier("nvda");
if (!sample) throw new Error("Missing NVDA sample");
const ctx = { thesis: sample.thesis, secSnapshot: sample.secSnapshot };

const SAMPLE_INPUTS: Record<string, unknown> = {
  compare_sec_periods: { fromFiscalYear: "FY2024", toFiscalYear: "FY2025" },
  evaluate_kpi_rule: { expression: "grossMarginPct > 60" },
  search_primary_filings: { query: "data center" },
};

it("keeps one unique name and trace name per tool", () => {
  const names = RESEARCH_TOOL_CATALOG.map((t) => t.name);
  const traces = RESEARCH_TOOL_CATALOG.map((t) => t.traceName);
  expect(new Set(names).size).toBe(names.length);
  expect(new Set(traces).size).toBe(traces.length);
  expect(traces.every((t) => t.startsWith("agent_"))).toBe(true);
});

it("preserves the deterministic pipeline order", () => {
  expect(PIPELINE_TOOL_SEQUENCE.map((t) => t.name)).toEqual([
    "inspect_sec_forensics",
    "stress_test_reverse_dcf",
    "audit_thesis_blindspots",
    "audit_supply_chain_peers",
    "check_portfolio_discipline",
    "audit_quarterly_drift",
    "analyze_live_market_regime",
    "audit_catalyst_and_value_trap",
    "search_sec_filing_excerpts",
    "recall_prior_review",
  ]);
  expect(INVESTIGATION_TOOLS.length + PIPELINE_TOOL_SEQUENCE.length).toBe(
    RESEARCH_TOOL_CATALOG.length,
  );
});

it("runs every catalog tool on the sample dossier with a cited finding", async () => {
  for (const spec of RESEARCH_TOOL_CATALOG) {
    const out = await spec.execute(ctx, SAMPLE_INPUTS[spec.name] ?? {});
    expect(out.finding.length, spec.name).toBeGreaterThan(0);
    expect(out.citation.length, spec.name).toBeGreaterThan(0);
  }
});

it("rejects malformed tool input before execution", async () => {
  const compare = RESEARCH_TOOL_CATALOG.find((t) => t.name === "compare_sec_periods");
  await expect(compare?.execute(ctx, { fromFiscalYear: 2024 })).rejects.toThrow();
});

it("compares working capital and operating cash with source, period and explicit missing bases", async () => {
  const compare = RESEARCH_TOOL_CATALOG.find((t) => t.name === "compare_sec_periods");
  const sec = ctx.secSnapshot;
  if (!sec?.annuals[0]) throw new Error("Missing annuals");
  const annuals = [
    {
      ...sec.annuals[0],
      fiscalYear: "FY2024",
      periodEndDate: "2024-01-28",
      operatingCashFlow: 100,
      inventory: 0,
      accountsReceivable: null,
      netIncome: 100,
    },
    {
      ...sec.annuals[0],
      fiscalYear: "FY2025",
      periodEndDate: "2025-01-26",
      operatingCashFlow: 80,
      inventory: 30,
      accountsReceivable: 60,
      netIncome: 120,
    },
  ];
  const out = await compare?.execute(
    { ...ctx, secSnapshot: { ...sec, annuals } },
    SAMPLE_INPUTS.compare_sec_periods,
  );
  expect(out?.finding).toContain("经营现金流 -20%");
  expect(out?.finding).toContain("净利润 +20%");
  expect(out?.finding).toContain("存货 —（基期为零）");
  expect(out?.finding).toContain("应收账款 —（缺少 FY2024）");
  expect(out?.citation).toContain(sec.fetchedAt);
  expect(out?.citation).toContain(sec.source);
});
it("attributes the lead forensic finding to its actual snapshot and explains unavailable checks", async () => {
  const tool = PIPELINE_TOOL_SEQUENCE.find((t) => t.name === "inspect_sec_forensics");
  const sec = ctx.secSnapshot;
  if (!tool || !sec) throw new Error("sample");
  const partial = {
    ...sec,
    annuals: sec.annuals.map((row) => ({
      ...row,
      accountsReceivable: null,
      inventory: null,
      sbc: null,
      operatingCashFlow: null,
    })),
  };
  const result = await tool.execute({ ...ctx, secSnapshot: partial }, {});
  expect(result.citation).toContain(sec.fetchedAt.slice(0, 10));
  expect(result.finding).toMatch(/无法核验|数据不足/);
  expect(result.finding).not.toMatch(/—%/);
});
