import { SubmitVersionedProposalArgsSchema } from "@kanon/core";
import { z } from "zod";
import { MCP_RESEARCH_TOOL_DEFINITIONS } from "./_mcp-research-tools";
import { AsOfArgs, DiffArgs } from "./_mcp-v3-tools";

const READ_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
const WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;
const IDEMPOTENT_WRITE_ANNOTATIONS = { ...WRITE_ANNOTATIONS, idempotentHint: true } as const;

const MCP_READ_TOOL_DEFINITIONS = [
  {
    name: "read_dossier_as_of",
    description: "Read a thesis revision and financial facts available as of a UTC date.",
    inputSchema: z.toJSONSchema(AsOfArgs, { io: "input" }),
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "diff_thesis_versions",
    description: "Compare two revisions of the same thesis.",
    inputSchema: z.toJSONSchema(DiffArgs, { io: "input" }),
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "list_portfolio_theses",
    description:
      "List all tracked investment theses in the authenticated KANON workspace with valuation risk/reward, base CAGR, readiness score, and portfolio analytics. When scenarioGap is set, the researcher has not entered scenarios and their figures are null.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "get_thesis_dossier",
    description:
      "Get the full 5-step fundamental research dossier for a single US equity ticker, including hypotheses, Reverse-DCF implied expectations, SEC forensic quality, quarterly reviews, and latest IC briefing. When valuation.scenarioGap is set, the researcher has not entered scenarios and their figures are null.",
    inputSchema: {
      type: "object",
      properties: { ticker: { type: "string", description: "US stock ticker, e.g. NVDA or MU" } },
      required: ["ticker"],
      additionalProperties: false,
    },
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "list_upcoming_catalysts",
    description:
      "List upcoming catalysts across active KANON theses, optionally filtered by ticker or high impact.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Optional ticker filter" },
        onlyHighImpact: { type: "boolean", description: "Return only high-impact catalysts" },
      },
      additionalProperties: false,
    },
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "get_sec_forensics",
    description:
      "Inspect 14-metric SEC XBRL forensic quality grade, red flags, working capital CCC, and annual/quarterly financials for a tracked ticker.",
    inputSchema: {
      type: "object",
      properties: { ticker: { type: "string", description: "US stock ticker, e.g. NVDA" } },
      required: ["ticker"],
      additionalProperties: false,
    },
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "search_sec_filing_excerpts",
    description:
      "Search cached SEC 10-K/10-Q full-text filing sections using BM25 ranking for primary evidence paragraphs and quarter-over-quarter changes.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker, e.g. NVDA or MU" },
        query: { type: "string", description: "Keywords or metrics to search inside filings" },
        limit: { type: "number", description: "Max excerpts to return (default 4, max 8)" },
      },
      required: ["ticker", "query"],
      additionalProperties: false,
    },
    annotations: READ_ANNOTATIONS,
  },
  {
    name: "get_portfolio_calibration",
    description:
      "Compute portfolio-wide cognitive discipline calibration, emotion attribution, Kelly position sizing comparison, and the weekly IC research digest.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ_ANNOTATIONS,
  },
] as const;

export const MCP_WRITE_TOOL_DEFINITIONS = [
  {
    name: "submit_versioned_proposal",
    description:
      "Submit a pending proposal against the current thesis snapshot. Requires read_write PAT scope.",
    inputSchema: z.toJSONSchema(SubmitVersionedProposalArgsSchema, { io: "input" }),
    annotations: IDEMPOTENT_WRITE_ANNOTATIONS,
  },
  {
    name: "append_cross_check_note",
    description:
      "Append a verified supply-chain or peer cross-check note (Step 3) to an existing thesis. Requires read_write PAT scope.",
    annotations: WRITE_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker, e.g. NVDA" },
        peerCompany: { type: "string", description: "Peer / customer / supplier company name" },
        peerRole: { type: "string", enum: ["upstream", "downstream", "competitor", "primary"] },
        topic: { type: "string" },
        sourceAnchor: { type: "string" },
        statement: { type: "string" },
        alignment: { type: "string", enum: ["aligned", "divergent", "pending"] },
        takeaway: { type: "string" },
        hypothesisId: { type: "string", description: "Optional hypothesis ID to link evidence" },
      },
      required: [
        "ticker",
        "peerCompany",
        "peerRole",
        "topic",
        "sourceAnchor",
        "statement",
        "alignment",
        "takeaway",
      ],
      additionalProperties: false,
    },
  },
  {
    name: "add_catalyst_event",
    description:
      "Add an upcoming catalyst milestone (Step 2) to a tracked thesis. Requires read_write PAT scope.",
    annotations: WRITE_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string" },
        title: { type: "string" },
        dateLabel: { type: "string", description: "e.g. FY27 Q1 or 2026-10-15" },
        category: {
          type: "string",
          enum: ["earnings", "product", "capital", "regulatory", "macro"],
        },
        impact: { type: "string", enum: ["high", "medium"] },
        direction: { type: "string", enum: ["bullish", "bearish", "binary"] },
        verificationMetric: { type: "string" },
        note: { type: "string" },
      },
      required: [
        "ticker",
        "title",
        "dateLabel",
        "category",
        "impact",
        "direction",
        "verificationMetric",
      ],
      additionalProperties: false,
    },
  },
  {
    name: "draft_quarterly_review",
    description:
      "Record a structured quarterly thesis review and optional hypothesis verdicts (Step 5). Draft only by default; live hypothesis statuses are unchanged. Requires read_write PAT scope.",
    annotations: WRITE_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string" },
        quarterLabel: { type: "string" },
        summary: { type: "string" },
        hypothesisVerdicts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              hypothesisId: { type: "string" },
              title: { type: "string" },
              verdict: { type: "string", enum: ["strengthened", "unchanged", "weakened"] },
              evidence: { type: "string" },
            },
            required: ["hypothesisId", "title", "verdict", "evidence"],
          },
        },
        applyStatusUpdates: {
          type: "boolean",
          description:
            "Defaults to false; pass true explicitly to apply hypothesis status updates.",
        },
      },
      required: ["ticker", "quarterLabel", "summary", "hypothesisVerdicts"],
      additionalProperties: false,
    },
  },
] as const;

export const MCP_TOOL_DEFINITIONS = [
  ...MCP_READ_TOOL_DEFINITIONS,
  ...MCP_WRITE_TOOL_DEFINITIONS,
  ...MCP_RESEARCH_TOOL_DEFINITIONS,
];
