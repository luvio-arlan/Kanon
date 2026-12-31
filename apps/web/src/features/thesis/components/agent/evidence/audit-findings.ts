import type { AgentTraceStep } from "@kanon/core";

const NON_EVIDENCE =
  /未检索到匹配段落|未找到相关段落|尚未同步|<.?(?:untrusted_evidence_|script\b)|^\s*\{\s*"|^\[假设情景|^暂无|^未配置|^无法获取|^未提供|^没有可用/i;

function isUsable(trace: AgentTraceStep) {
  if (trace.status !== "done" || !trace.citation.trim() || !trace.finding.trim()) return false;
  if (/待拉取|未命中|未接入/.test(trace.citation)) return false;
  return !NON_EVIDENCE.test(trace.finding);
}

function readable(trace: AgentTraceStep) {
  const raw = trace.finding.trim();
  if (!raw.startsWith("revenueDeltaPct=")) return trace;
  return { ...trace, finding: raw.split("\n").slice(1).join("\n").trim() };
}

export function auditFindings(traces: readonly AgentTraceStep[]) {
  return traces.map(readable).filter(isUsable);
}

export function auditReference(rows: readonly AgentTraceStep[], id: string) {
  if (!/^T[1-9]\d*$/i.test(id)) return undefined;
  return rows.find((t) => t.stepIndex === Number(id.slice(1)));
}

export function filterFindings(rows: readonly AgentTraceStep[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  if (/^t\d+$/.test(q)) {
    const match = auditReference(rows, q);
    return match ? [match] : [];
  }
  return rows.filter((t) =>
    [t.citation, t.label, t.finding].some((value) => value.toLowerCase().includes(q)),
  );
}
