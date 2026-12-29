import type { Hypothesis } from "../../schemas/thesis";
import type { DiagnosisFinding, DiagnosisInput } from "./diagnosis-types";

const LISTED = 3;

const isOpen = (h: Hypothesis) => h.status === "watching" || h.status === "warning";

export function isHypothesisDue(h: Hypothesis, today: string): boolean {
  return isOpen(h) && Boolean(h.checkBy) && (h.checkBy ?? "") <= today.slice(0, 10);
}

export function dueFinding({ thesis, today }: DiagnosisInput): DiagnosisFinding | null {
  const due = thesis.hypotheses.filter((h) => isHypothesisDue(h, today));
  const first = due[0];
  if (!first) return null;
  return {
    id: "hypothesis-due",
    dimension: "judgement",
    severity: "watch",
    title: `${due.length} 条假设到了检验日，还没有结论`,
    basis: due.slice(0, LISTED).map((h) => ({ label: h.checkBy ?? "", value: h.title })),
    source: "核心假设",
    nextCheck: "对照最新披露给出结论，或写明为何延后",
    question: `「${first.title}」到了检验日，最新披露支持还是反对它？`,
    step: 2,
  };
}

export function undatedFinding({ thesis }: DiagnosisInput): DiagnosisFinding | null {
  const undated = thesis.hypotheses.filter((h) => isOpen(h) && !h.checkBy && !h.kpiRule);
  const first = undated[0];
  if (!first) return null;
  return {
    id: "hypothesis-undated",
    dimension: "judgement",
    severity: "gap",
    title: `${undated.length} 条假设没写什么时候见分晓`,
    basis: undated.slice(0, LISTED).map((h) => ({ label: h.metricLabel, value: h.threshold })),
    source: "核心假设",
    nextCheck: "填上检验日，或绑定一个财报指标",
    question: `「${first.title}」最早在哪次披露后能分出对错？`,
    step: 2,
  };
}

export function unsupportedFinding({ thesis }: DiagnosisInput): DiagnosisFinding | null {
  const settled = thesis.crossChecks.filter((c) => c.alignment !== "pending");
  if (settled.length === 0) return null;
  const covered = new Set(settled.map((c) => c.hypothesisId));
  const bare = thesis.hypotheses.filter((h) => !covered.has(h.id) && !h.kpiRule);
  const first = bare[0];
  if (!first) return null;
  return {
    id: "hypothesis-unsupported",
    dimension: "evidence",
    severity: "watch",
    title: `${bare.length} 条假设还没有对应的证据`,
    basis: bare.slice(0, LISTED).map((h) => ({ label: h.metricLabel, value: h.title })),
    source: "产业链互证",
    nextCheck: "给每条假设找一条可核对的披露，支持或反对都算",
    question: `哪份公开披露最能检验「${first.title}」？`,
    step: 3,
  };
}
