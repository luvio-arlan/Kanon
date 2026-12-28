import { formatPct } from "../display/display-format";
import { parseCatalystSortKey } from "../institutional/catalyst-radar";
import { isOverCap } from "../portfolio-analytics";
import { calendarKey, daysBetweenDates } from "./diagnosis-dates";
import type { DiagnosisFinding, DiagnosisInput, DiagnosisRuleOutput } from "./diagnosis-types";

export const REVIEW_STALE_DAYS = 100;
const MIN_EXIT_RULE_LENGTH = 4;
const UNDATED_CATALYST_KEY = 99_991_231;

function exitRuleFinding({ thesis }: DiagnosisInput): DiagnosisFinding | null {
  if (thesis.currentWeightPct <= 0) return null;
  const hasExit = thesis.disciplineEntries.some(
    (e) => e.exitRule.trim().length >= MIN_EXIT_RULE_LENGTH,
  );
  if (hasExit) return null;
  return {
    id: "position-without-exit",
    dimension: "discipline",
    severity: "breach",
    title: "已有仓位，但没有离场条件",
    basis: [{ label: "当前仓位", value: formatPct(thesis.currentWeightPct) }],
    source: "纪律记录",
    nextCheck: "写下一条可观察、可核对的离场条件",
    question: "什么可观察的事实出现时，我应该承认判断错误？",
    step: 5,
  };
}

function capFinding({ thesis }: DiagnosisInput): DiagnosisFinding | null {
  if (!isOverCap(thesis.currentWeightPct, thesis.targetMaxWeightPct)) return null;
  return {
    id: "over-cap",
    dimension: "discipline",
    severity: "breach",
    title: "仓位超过你设定的上限",
    basis: [
      { label: "当前仓位", value: formatPct(thesis.currentWeightPct) },
      { label: "上限", value: formatPct(thesis.targetMaxWeightPct) },
    ],
    source: "仓位设置",
    nextCheck: "复核上限是否仍合适，并记录决定与理由",
    question: "仓位超过上限后，组合最大的单一风险来自哪里？",
    step: 5,
  };
}

function overdueCatalystFinding({ thesis, today }: DiagnosisInput): DiagnosisFinding | null {
  const now = calendarKey(today);
  const overdue = thesis.catalysts.filter((c) => {
    const key = parseCatalystSortKey(c.dateLabel);
    return c.status === "upcoming" && key !== UNDATED_CATALYST_KEY && key < now;
  });
  const first = overdue[0];
  if (!first) return null;
  return {
    id: "overdue-catalyst",
    dimension: "discipline",
    severity: "watch",
    title: `${overdue.length} 个催化剂已到期，还没有记录结果`,
    basis: overdue.slice(0, 3).map((c) => ({ label: c.dateLabel, value: c.title })),
    source: "催化剂日程",
    nextCheck: "逐项标记兑现或落空，并更新相关假设",
    question: `「${first.title}」的结果如何，${first.verificationMetric} 是否符合预期？`,
    step: 2,
  };
}

function staleReviewFinding({ thesis, today }: DiagnosisInput): DiagnosisFinding | null {
  const age = daysBetweenDates(thesis.updatedAt, today);
  if (!Number.isFinite(age) || age <= REVIEW_STALE_DAYS) return null;
  return {
    id: "stale-review",
    dimension: "discipline",
    severity: "watch",
    title: `档案 ${age} 天没有更新`,
    basis: [{ label: "上次更新", value: thesis.updatedAt.slice(0, 10) }],
    source: "修订记录",
    nextCheck: "用最近一期财报做一次季度复盘",
    question: "自上次更新以来，哪些披露可能改变我的判断？",
    step: 5,
  };
}

export function diagnoseDiscipline(input: DiagnosisInput): DiagnosisRuleOutput {
  const findings = [
    exitRuleFinding(input),
    capFinding(input),
    overdueCatalystFinding(input),
    staleReviewFinding(input),
  ].filter((f): f is DiagnosisFinding => f !== null);
  return { findings, checked: 4, skipped: [] };
}
