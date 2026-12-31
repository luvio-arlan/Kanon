import {
  type CrossCheck,
  evaluateHypothesisKpi,
  type Hypothesis,
  type HypothesisKpiEvaluation,
  type SecSnapshot,
  type ThesisDetail,
} from "@kanon/core";

export function financialSource(sec: Pick<SecSnapshot, "source"> | null) {
  if (!sec) return "未提供财报";
  if (sec.source === "manual-verified") return "手工录入";
  if (sec.source === "cached-seed") return "样例快照";
  return "SEC";
}

function reviewPriority(
  h: Hypothesis,
  kpi: HypothesisKpiEvaluation | null,
  conflict: CrossCheck | undefined,
  supported: boolean,
) {
  if (h.status === "invalidated") return 0;
  if (kpi?.passed === false) return 1;
  if (conflict) return 2;
  if (h.status === "warning") return 3;
  return supported || kpi?.passed === true ? 5 : 4;
}

function nextObservation(conflict: CrossCheck | undefined, kpi: HypothesisKpiEvaluation | null) {
  if (conflict)
    return `对照${conflict.peerCompany}（${conflict.sourceAnchor}）与公司同期披露，区分统计口径差异与经营变化。`;
  if (kpi?.passed === false) return "复核实测偏离是否持续，并重估受影响的情景输入。";
  return "记录下次披露的期间、实绩与出处，说明什么结果会改变判断。";
}

export function reviewHypotheses(thesis: ThesisDetail, sec: SecSnapshot | null) {
  return thesis.hypotheses
    .map((hypothesis, index) => {
      const checks = thesis.crossChecks.filter((c) => c.hypothesisId === hypothesis.id);
      const conflict = checks.find((c) => c.alignment === "divergent");
      const kpi = evaluateHypothesisKpi(hypothesis, sec?.annuals ?? [], sec?.quarterlies ?? []);
      const support = checks.find((c) => c.alignment === "aligned");
      const priority = reviewPriority(hypothesis, kpi, conflict, Boolean(support));
      const test = `${hypothesis.metricLabel}（${hypothesis.threshold}）`;
      const evidence = [
        kpi ? `${kpi.metricLabel}：${kpi.verdictText}` : "",
        conflict
          ? `分歧：${conflict.peerCompany} · ${conflict.sourceAnchor}：${conflict.statement.slice(0, 160)}`
          : support
            ? `一致记录：${support.peerCompany} · ${support.sourceAnchor}`
            : "无已核对的关联记录",
      ]
        .filter(Boolean)
        .join("；");
      const next = `H${index + 1} 核对${test}。${nextObservation(conflict, kpi)}`;
      return { hypothesis, index, kpi, conflict, priority, evidence, next };
    })
    .sort((a, b) => a.priority - b.priority);
}

export function reviewPacket(thesis: ThesisDetail, sec: SecSnapshot | null) {
  const rows = reviewHypotheses(thesis, sec);
  const hypotheses = rows
    .map(
      ({ hypothesis: h, index, kpi }) =>
        `H${index + 1}[${h.status}] ${h.title} | 指标:${h.metricLabel} 红线:${h.threshold}${kpi ? ` | 自动核验:${kpi.metricLabel} ${kpi.verdictText}` : ""} | 笔记:${h.note.slice(0, 180)}`,
    )
    .join("\n");
  const checks = thesis.crossChecks
    .map((c) => {
      const row = rows.find((r) => r.hypothesis.id === c.hypothesisId);
      if (c.alignment === "pending")
        return `[${row ? `H${row.index + 1}` : "未挂载"}/pending] 待核验，不能用作依据`;
      return `[${row ? `H${row.index + 1}` : "未挂载"}/${c.peerRole}/${c.alignment}] ${c.peerCompany} · ${c.topic}（${c.sourceAnchor}）记录:${c.statement.slice(0, 200)} | 研究者解读:${c.takeaway.slice(0, 100)}`;
    })
    .join("\n");
  return `假设（按复核优先级，编号沿用档案）：\n${hypotheses}\n产业链记录（pending 不算证据）：\n${checks || "暂无"}`;
}
