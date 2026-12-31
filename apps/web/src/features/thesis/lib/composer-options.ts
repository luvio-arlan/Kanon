import { hasLocalOnlyMarker, type ResearchNote, type ThesisDetail } from "@kanon/core";

export interface ComposerOption {
  id: string;
  label: string;
  hint: string;
  insert?: string;
  action?: "audit" | "reset";
}

export interface ComposerTrigger {
  kind: "command" | "reference";
  start: number;
  query: string;
}

const COMMANDS: readonly ComposerOption[] = [
  {
    id: "compare",
    label: "单季对比",
    hint: "相邻单季对比并检查现金流",
    insert: "最新单季的营收、毛利率和经营现金流环比如何？有哪些证据缺口？",
  },
  {
    id: "refute",
    label: "反驳",
    hint: "找最能推翻核心判断的证据",
    insert: "找出最能推翻我核心判断的一条证据，并列出原文出处。",
  },
  {
    id: "verify",
    label: "核对",
    hint: "对照最新财报原文",
    insert: "最新 10-K/Q 新增风险措辞是什么？",
  },
  {
    id: "valuation",
    label: "估值",
    hint: "拆解现价隐含的预期",
    insert: "现价隐含增速最脆弱的核心假设？",
  },
  {
    id: "review",
    label: "复盘",
    hint: "按最近一期披露检查假设",
    insert: "按最近一期披露，哪些假设得到印证，哪些需要下调？",
  },
  { id: "audit", label: "审计", hint: "跑一轮完整的投委会审计", action: "audit" },
  { id: "reset", label: "新话题", hint: "清空当前对话", action: "reset" },
];

const MAX_REFERENCE_LENGTH = 72;

function quote(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return `「${flat.length > MAX_REFERENCE_LENGTH ? `${flat.slice(0, MAX_REFERENCE_LENGTH)}…` : flat}」`;
}

export function buildReferenceOptions(
  thesis: ThesisDetail,
  notes: readonly ResearchNote[],
): ComposerOption[] {
  const hypotheses = thesis.hypotheses
    .map((h, index) => ({ h, index }))
    .filter(({ h }) => !hasLocalOnlyMarker(h))
    .map(({ h, index }) => ({
      id: h.id,
      label: `H${index + 1} ${h.title}`,
      hint: h.threshold || "未写证伪阈值",
      insert: quote(`H${index + 1} ${h.title}${h.threshold ? `（${h.threshold}）` : ""}`),
    }));
  const catalysts = thesis.catalysts
    .filter((c) => c.status === "upcoming" && !hasLocalOnlyMarker(c))
    .slice(0, 3)
    .map((c) => ({ id: c.id, label: c.title, hint: "催化剂", insert: quote(c.title) }));
  const records = notes
    .filter((n) => !hasLocalOnlyMarker(n))
    .slice(0, 6)
    .map((n) => ({
      id: n.id,
      label: n.title,
      hint: `笔记 ${n.periodLabel}`,
      insert: quote(`${n.periodLabel} ${n.title}`),
    }));
  return [
    ...hypotheses,
    { id: "valuation", label: "三情景估值", hint: "目标价与买点", insert: quote("三情景估值") },
    ...catalysts,
    ...records,
  ].filter((option) => !hasLocalOnlyMarker(option));
}

export function detectComposerTrigger(value: string, caret: number): ComposerTrigger | null {
  const before = value.slice(0, caret);
  const command = /^[/、](\S*)$/.exec(before);
  if (command) return { kind: "command", start: 0, query: command[1] ?? "" };
  const reference = /@([^\s@「」]*)$/.exec(before);
  if (!reference) return null;
  return { kind: "reference", start: reference.index, query: reference[1] ?? "" };
}

export function filterComposerOptions(
  trigger: ComposerTrigger,
  references: readonly ComposerOption[],
): ComposerOption[] {
  const source = trigger.kind === "command" ? COMMANDS : references;
  const query = trigger.query.toLowerCase();
  if (!query) return [...source];
  return source.filter((o) => `${o.label}${o.hint}`.toLowerCase().includes(query));
}

export function applyComposerOption(
  value: string,
  caret: number,
  trigger: ComposerTrigger,
  option: ComposerOption,
): string {
  const insert = option.insert ?? "";
  if (trigger.kind === "command") return insert;
  return `${value.slice(0, trigger.start)}${insert}${value.slice(caret)}`;
}
