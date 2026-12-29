import type { SecSnapshot } from "../../schemas/research";
import { daysBetweenDates } from "./diagnosis-dates";
import type { DiagnosisFinding, DiagnosisInput, DiagnosisRuleOutput } from "./diagnosis-types";
import { unsupportedFinding } from "./hypothesis-coverage";

const ONE_SIDED_MIN_CHECKS = 3;
export const DISCLOSURE_STALE_DAYS = 140;

function crossCheckFinding({ thesis }: DiagnosisInput): DiagnosisFinding | null {
  const settled = thesis.crossChecks.filter((c) => c.alignment !== "pending");
  const divergent = settled.filter((c) => c.alignment === "divergent");
  const base = { dimension: "evidence", source: "产业链互证", step: 3 } as const;
  if (settled.length === 0)
    return {
      ...base,
      id: "no-cross-check",
      severity: "gap",
      title: "判断还没有第三方印证",
      basis: [
        { label: "已核对", value: "0 条" },
        { label: "待核对", value: `${thesis.crossChecks.length} 条` },
      ],
      nextCheck: "从客户、供应商或对手的披露中找一条可核对的原文",
      question: "哪家上下游或竞争对手的披露最能检验我的核心假设？",
    };
  const loose = divergent.find((c) => !c.hypothesisId);
  if (loose)
    return {
      ...base,
      id: `divergence-unlinked-${loose.id}`,
      severity: "watch",
      title: `一条分歧没有挂到任何假设：${loose.peerCompany}`,
      basis: [{ label: loose.topic, value: loose.takeaway }],
      nextCheck: "指明它动摇哪条假设，或说明为何无关",
      question: `${loose.peerCompany} 关于「${loose.topic}」的说法会动摇我的哪条假设？`,
    };
  if (divergent.length === 0 && settled.length >= ONE_SIDED_MIN_CHECKS)
    return {
      ...base,
      id: "one-sided-evidence",
      severity: "watch",
      title: `${settled.length} 条证据全部支持你的判断`,
      basis: [
        { label: "一致", value: `${settled.length} 条` },
        { label: "分歧", value: "0 条" },
      ],
      nextCheck: "专门去找一条反对你的披露",
      question: "公开披露里，最能反驳我这个判断的证据是什么？",
    };
  return null;
}

function latestPeriodEnd(snapshot: SecSnapshot): string | null {
  const ends = [
    ...snapshot.quarterlies.map((q) => q.endDate),
    ...snapshot.annuals.map((a) => a.periodEndDate ?? ""),
  ].filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d));
  return ends.sort().at(-1)?.slice(0, 10) ?? null;
}

export function diagnoseEvidence(input: DiagnosisInput): DiagnosisRuleOutput {
  const findings: DiagnosisFinding[] = [];
  const cross = crossCheckFinding(input);
  if (cross) findings.push(cross);
  const unsupported = unsupportedFinding(input);
  if (unsupported) findings.push(unsupported);
  const { secSnapshot, today } = input;
  if (secSnapshot === undefined) return { findings, checked: 2, skipped: [] };
  const end = secSnapshot ? latestPeriodEnd(secSnapshot) : null;
  if (!end)
    return {
      findings,
      checked: 2,
      skipped: [{ check: "财报时效", reason: "没有带报告期的财报数据" }],
    };
  const age = daysBetweenDates(end, today);
  if (age > DISCLOSURE_STALE_DAYS)
    findings.push({
      id: "stale-disclosure",
      dimension: "evidence",
      severity: "watch",
      title: `最近一期财报已过去 ${age} 天`,
      basis: [{ label: "报告期截止", value: end }],
      source: "财务数据快照",
      nextCheck: "同步最新季报后再看实测对照",
      question: "最近一期财报里，哪几个数字与我的假设直接相关？",
      step: 3,
    });
  return { findings, checked: 3, skipped: [] };
}
