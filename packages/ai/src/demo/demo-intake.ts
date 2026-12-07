import type { IntakeSourceKind } from "@kanon/core";

interface DemoIntakeDoc {
  title: string;
  sourceKind: IntakeSourceKind;
  docVersion: string;
  text: string;
}

/** Key-figure excerpts whose numbers match the cached SEC snapshots, run through the real intake extractor. */
export const DEMO_INTAKE_DOCS: Readonly<Record<string, DemoIntakeDoc>> = {
  MU: {
    title: "FY2025 10-K 关键数字摘录",
    sourceKind: "filing_text",
    docVersion: "fy2025-10k",
    text: [
      "--- Page 1 ---",
      "FY2025 GAAP revenue was US$ 37.4 billion driven by data center HBM demand.",
      "FY2025 GAAP gross margin reached 42.6%.",
    ].join("\n"),
  },
  NVDA: {
    title: "FY2026 10-K 关键数字摘录",
    sourceKind: "filing_text",
    docVersion: "fy2026-10k",
    text: [
      "--- Page 1 ---",
      "FY2026 GAAP revenue was US$ 196.2 billion with strong hyperscaler demand.",
      "FY2026 GAAP gross margin reached 74.2%.",
    ].join("\n"),
  },
  TSM: {
    title: "FY2024 20-F 关键数字摘录",
    sourceKind: "filing_text",
    docVersion: "fy2024-20f",
    text: [
      "--- Page 1 ---",
      "FY2024 IFRS revenue was US$ 90.1 billion led by HPC platforms.",
      "FY2024 IFRS gross margin reached 56.1%.",
    ].join("\n"),
  },
};
