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
