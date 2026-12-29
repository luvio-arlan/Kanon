import type { Hypothesis, HypothesisStatus } from "../../schemas/thesis";
import { evaluateHypothesisKpi } from "../models/hypothesis-evaluator";
import type {
  DiagnosisFinding,
  DiagnosisInput,
  DiagnosisRuleOutput,
  DiagnosisSkipped,
} from "./diagnosis-types";
import { dueFinding, undatedFinding } from "./hypothesis-coverage";

const MIN_ARGUMENT_LENGTH = 8;

const STATUS_LABEL: Record<HypothesisStatus, string> = {
  validated: "已验证",
  watching: "观察中",
  warning: "预警",
  invalidated: "已证伪",
};

function statusFinding(h: Hypothesis, index: number): DiagnosisFinding | null {
  if (h.status !== "warning" && h.status !== "invalidated") return null;
  return {
    id: `hypothesis-${h.status}-${h.id}`,
    dimension: "judgement",
    severity: "breach",
    title: `H${index + 1} ${STATUS_LABEL[h.status]}：${h.title}`,
    basis: [
      { label: h.metricLabel, value: h.threshold },
      { label: "你的标记", value: STATUS_LABEL[h.status] },
    ],
    source: "核心假设",
    nextCheck: "重估依赖这条假设的情景，或写明为何仍成立",
    question: `H${index + 1}「${h.title}」已${STATUS_LABEL[h.status]}，三情景里哪些输入依赖它？`,
    step: 2,
  };
}

function kpiFinding(
  h: Hypothesis,
  index: number,
  input: DiagnosisInput,
): DiagnosisFinding | DiagnosisSkipped | null {
  if (!h.kpiRule) return null;
  const check = `H${index + 1} 实测对照`;
  const snapshot = input.secSnapshot;
  if (snapshot === undefined) return null;
  const evaluation = evaluateHypothesisKpi(h, snapshot?.annuals ?? [], snapshot?.quarterlies ?? []);
  if (!evaluation || evaluation.passed === null) return { check, reason: "尚无可用披露数据" };
  const alreadyFlagged = h.status === "warning" || h.status === "invalidated";
  if (evaluation.passed || alreadyFlagged) return null;
  const contradicts = h.status === "validated";
  return {
    id: `hypothesis-kpi-${h.id}`,
    dimension: "judgement",
    severity: contradicts ? "breach" : "watch",
    title: contradicts
      ? `H${index + 1} 标为已验证，实测未达阈值`
      : `H${index + 1} 实测未达阈值：${h.title}`,
    basis: [
      { label: evaluation.metricLabel, value: evaluation.formattedActual },
      { label: "阈值", value: evaluation.formattedTarget },
    ],
    source: evaluation.verdictText,
    nextCheck: "核对披露口径与期间，再更新假设状态",
    question: `H${index + 1} 的${evaluation.metricLabel}为什么没有达到 ${evaluation.formattedTarget}？`,
    step: 2,
  };
}

function missingArgumentFindings({ thesis }: DiagnosisInput): DiagnosisFinding[] {
  const f = thesis.businessFilter;
  const findings: DiagnosisFinding[] = [];
  if (f.preMortem.trim().length < MIN_ARGUMENT_LENGTH)
    findings.push({
      id: "missing-pre-mortem",
      dimension: "judgement",
      severity: "gap",
      title: "没有写下判断会怎样出错",
      basis: [{ label: "逆向压力推演", value: "未填写" }],
      source: "商业质量评估",
      nextCheck: "写出最可能的失败路径与最早信号",
      question: "这个判断最可能以什么方式出错，最早会在哪个披露指标上看到？",
      step: 1,
    });
  if (f.variantPerception.trim().length < MIN_ARGUMENT_LENGTH)
    findings.push({
      id: "missing-variant",
      dimension: "judgement",
      severity: "gap",
      title: "没有写下与市场的分歧",
      basis: [{ label: "核心预期差", value: "未填写" }],
      source: "商业质量评估",
      nextCheck: "写明你与价格隐含预期不同在哪里",
      question: "现价隐含了什么预期，我的判断与它差在哪里？",
      step: 1,
    });
  return findings;
}

function isFinding(item: DiagnosisFinding | DiagnosisSkipped): item is DiagnosisFinding {
  return "severity" in item;
}

export function diagnoseJudgement(input: DiagnosisInput): DiagnosisRuleOutput {
  const { hypotheses } = input.thesis;
  const measured = hypotheses
    .map((h, i) => kpiFinding(h, i, input))
    .filter((item): item is DiagnosisFinding | DiagnosisSkipped => item !== null);
  const skipped = measured.filter((m): m is DiagnosisSkipped => !isFinding(m));
  const dated = [dueFinding(input), undatedFinding(input)];
  const ruled = input.secSnapshot === undefined ? 0 : hypotheses.filter((h) => h.kpiRule).length;
  return {
    findings: [
      ...hypotheses.map(statusFinding).filter((f): f is DiagnosisFinding => f !== null),
      ...measured.filter(isFinding),
      ...missingArgumentFindings(input),
      ...dated.filter((f): f is DiagnosisFinding => f !== null),
    ],
    checked: hypotheses.length + 4 + ruled - skipped.length,
    skipped,
  };
}
