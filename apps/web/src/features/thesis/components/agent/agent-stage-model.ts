import type { AgentTraceStep } from "@kanon/core";
import type { AgentLogStepStatus } from "@kanon/ui";

export interface AuditStageItem {
  id: string;
  code: string;
  title: string;
  status: AgentLogStepStatus;
  summary: string | null;
}

interface StageSpec {
  id: string;
  code: string;
  title: string;
  primaryTools: readonly string[];
  extraTools: readonly string[];
}

const AUDIT_STAGE_SPECS: readonly StageSpec[] = [
  {
    id: "forensics",
    code: "01",
    title: "财务法证与盈利质量核验",
    primaryTools: ["inspect_sec_forensics"],
    extraTools: ["agent_inspect_financials", "agent_compare_sec_periods"],
  },
  {
    id: "valuation",
    code: "02",
    title: "反向 DCF 与安全买点测算",
    primaryTools: ["stress_test_reverse_dcf", "analyze_live_market_regime"],
    extraTools: ["agent_valuation_what_if"],
  },
  {
    id: "hypotheses",
    code: "03",
    title: "核心假设、预期差与产业链印证",
    primaryTools: [
      "audit_thesis_blindspots",
      "audit_supply_chain_peers",
      "audit_catalyst_and_value_trap",
    ],
    extraTools: ["agent_evaluate_kpi_rule"],
  },
  {
    id: "discipline",
    code: "04",
    title: "季度漂移与零杠杆交易纪律复核",
    primaryTools: ["check_portfolio_discipline", "audit_quarterly_drift"],
    extraTools: ["agent_audit_guidance", "agent_check_peers"],
  },
  {
    id: "investigation",
    code: "05",
    title: "一阶原文检索与反方深度质询",
    primaryTools: ["search_sec_filing_excerpts"],
    extraTools: ["agent_search_filings", "agent_inspect_intel_and_forecasts"],
  },
  {
    id: "synthesis",
    code: "06",
    title: "投委会四角色辩论与修订提案凝练",
    primaryTools: [],
    extraTools: [],
  },
];

const NOISY_TRACE_RE =
  /未检索到匹配段落|<untrusted_evidence_|revenueDeltaPct=|grossMarginDeltaBps=|baseline\.fairValuePerShare=|\{\s*"/;

function isReadableFinding(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && !NOISY_TRACE_RE.test(trimmed);
}

function summarizeStage(
  spec: StageSpec,
  byTool: ReadonlyMap<string, AgentTraceStep[]>,
  autonomousCount: number,
): string | null {
  for (const name of spec.primaryTools) {
    const match = byTool.get(name)?.find((t) => isReadableFinding(t.finding));
    if (match) return match.finding.trim();
  }
  if (spec.id === "investigation" && autonomousCount > 0) {
    return `已完成 ${autonomousCount} 项反方跨工具检索与口径核验。`;
  }
  if (spec.id === "synthesis") {
    return "已完成多空辩论综合裁决与可采纳修订提案凝练。";
  }
  return null;
}

function isStageDone(
  spec: StageSpec,
  doneTools: ReadonlySet<string>,
  ctx: {
    running: boolean;
    hasPartial: boolean;
    hasBriefing: boolean;
    hasAutonomous: boolean;
    hasAnyTrace: boolean;
  },
): boolean {
  if (!ctx.running && (ctx.hasBriefing || ctx.hasAnyTrace)) return true;
  if (spec.id === "synthesis") return ctx.hasBriefing;
  if (spec.id === "investigation") {
    const baseDone = doneTools.has("search_sec_filing_excerpts");
    if (ctx.hasBriefing || ctx.hasPartial || ctx.hasAutonomous) return true;
    return !ctx.running && baseDone;
  }
  return spec.primaryTools.every((tool) => doneTools.has(tool));
}

export function buildAuditStages(params: {
  traces: readonly AgentTraceStep[];
  running: boolean;
  hasPartial: boolean;
  hasBriefing: boolean;
}): AuditStageItem[] {
  const byTool = new Map<string, AgentTraceStep[]>();
  const doneTools = new Set<string>();
  let autonomousCount = 0;
  for (const step of params.traces) {
    const bucket = byTool.get(step.toolName) ?? [];
    bucket.push(step);
    byTool.set(step.toolName, bucket);
    if (step.status === "done") doneTools.add(step.toolName);
    if (step.toolName.startsWith("agent_")) autonomousCount += 1;
  }
  const ctx = {
    running: params.running,
    hasPartial: params.hasPartial,
    hasBriefing: params.hasBriefing,
    hasAutonomous: autonomousCount > 0,
    hasAnyTrace: params.traces.length > 0,
  };
  let foundActive = false;
  return AUDIT_STAGE_SPECS.map((spec) => {
    const done = isStageDone(spec, doneTools, ctx);
    let status: AgentLogStepStatus = "pending";
    if (done) {
      status = "done";
    } else if (!foundActive && params.running) {
      status = "active";
      foundActive = true;
    }
    return {
      id: spec.id,
      code: spec.code,
      title: spec.title,
      status,
      summary: summarizeStage(spec, byTool, autonomousCount),
    };
  });
}
