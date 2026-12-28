import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisDimensionReport,
  type DiagnosisFinding,
  diagnoseThesis,
  todayIsoUtc,
} from "@kanon/core";
import { z } from "zod";
import { defineResearchTool, type ResearchContext, type ResearchToolResult } from "./research-tool";

function dimensionLine(report: DiagnosisDimensionReport): string {
  if (report.findingCount > 0) return `${report.label} ${report.findingCount} 项`;
  return report.state === "unknown" ? `${report.label} 未检查` : `${report.label} 未见异常`;
}

function findingLine(finding: DiagnosisFinding): string {
  const basis = finding.basis.map((b) => `${b.label} ${b.value}`).join("，");
  return `【${DIAGNOSIS_SEVERITY_LABEL[finding.severity]}】${finding.title}（${basis}；来源：${finding.source}）。下一步：${finding.nextCheck}`;
}

export function thesisDiagnosisFinding(
  ctx: ResearchContext,
  limit: number,
  today = todayIsoUtc(),
): ResearchToolResult {
  const { thesis, secSnapshot } = ctx;
  const diagnosis = diagnoseThesis({ thesis, secSnapshot, today });
  const shown = diagnosis.findings.slice(0, limit);
  const hidden = diagnosis.findings.length - shown.length;
  const skipped = diagnosis.skipped.map((s) => `${s.check}（${s.reason}）`).join("、");
  return {
    finding: [
      `五维诊断：${diagnosis.dimensions.map(dimensionLine).join("；")}。`,
      ...shown.map(findingLine),
      hidden > 0 ? `另有 ${hidden} 项未列出。` : "",
      skipped ? `缺少数据而未检查：${skipped}。` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    citation: `KANON 五维诊断 · ${thesis.ticker} · ${today}`,
    factual: true,
  };
}

export const DIAGNOSIS_TOOLS = [
  defineResearchTool({
    name: "diagnose_thesis",
    label: "五维诊断：判断、证据、估值、会计、纪律",
    description:
      "List contradictions, missing evidence and items to watch across judgement, evidence, valuation, accounting and discipline. Each finding carries its basis, source and next check; checks without data are reported as not run.",
    input: z.object({ limit: z.number().int().min(1).max(20).default(8) }),
    run: (ctx, input) => thesisDiagnosisFinding(ctx, input.limit),
  }),
];
