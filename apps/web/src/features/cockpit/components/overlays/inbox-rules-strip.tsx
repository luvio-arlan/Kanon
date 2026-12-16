"use client";

import { DISCIPLINE_RULE_KINDS, resolveThesisCurrency } from "@kanon/core";
import { Badge, Button, DisciplineSwitch, formatMoney } from "@kanon/ui";
import { IconBell } from "@tabler/icons-react";
import type { AlertRuleRow } from "../../lib/inbox-ledger-api";

function formatRuleLabel(
  rule: AlertRuleRow,
  tickerByThesisId?: ReadonlyMap<string, string>,
): string {
  if (rule.kind === "price_hurdle") {
    const p = Number(rule.configJson?.targetPrice);
    const dir = rule.configJson?.direction === "above" ? "≥" : "≤";
    const ticker = rule.thesisId ? (tickerByThesisId?.get(rule.thesisId) ?? "") : "";
    const cur = resolveThesisCurrency({ ticker });
    return Number.isFinite(p) && p > 0 ? `价格 ${dir} ${formatMoney(p, cur)}` : "价格阈值";
  }
  if (rule.kind === "pe_band_breach") return "P/E 分位越界";
  if (rule.kind === "form8k_redflag") return "8-K 重大公告";
  if (rule.kind === "forecast_due") return "预测到期结算";
  return DISCIPLINE_RULE_LABELS[rule.kind];
}

const DISCIPLINE_RULE_LABELS: Record<(typeof DISCIPLINE_RULE_KINDS)[number], string> = {
  irr_ladder_entry: "IRR 买点阶梯",
  kpi_falsified: "KPI 证伪",
  position_limit_breach: "单票仓位上限",
  review_overdue: "季度复盘逾期",
};

function missingDisciplineKinds(rules: readonly AlertRuleRow[]) {
  return DISCIPLINE_RULE_KINDS.filter((k) => !rules.some((r) => r.kind === k && !r.thesisId));
}

function RuleEnableButtons({
  rules,
  onToggleRule,
}: {
  rules: readonly AlertRuleRow[];
  onToggleRule: (rule: AlertRuleRow) => void;
}) {
  const missingDiscipline = missingDisciplineKinds(rules);
  const enable = (kind: AlertRuleRow["kind"]) =>
    onToggleRule({ id: "", kind, enabled: false, configJson: {} });
  return (
    <div className="flex gap-1">
      {missingDiscipline.length > 0 ? (
        <Button variant="ghost" size="sm" onClick={() => missingDiscipline.forEach(enable)}>
          <span>开启纪律提醒</span>
        </Button>
      ) : null}
      {!rules.some((r) => r.kind === "forecast_due") ? (
        <Button variant="ghost" size="sm" onClick={() => enable("forecast_due")}>
          <span>开启预测到期</span>
        </Button>
      ) : null}
    </div>
  );
}

export function AlertRulesStrip({
  rules,
  tickerByThesisId,
  onToggleRule,
}: {
  rules: readonly AlertRuleRow[];
  tickerByThesisId?: ReadonlyMap<string, string>;
  onToggleRule: (rule: AlertRuleRow) => void;
}) {
  const activeCount = rules.filter((r) => r.enabled).length;
  return (
    <div className="space-y-2 rounded-control border border-hairline bg-canvas/40 px-3.5 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-ink-secondary">
          <IconBell size={14} stroke={1.5} className="text-ink-muted" />
          <span>监控规则</span>
          <Badge variant="mono">{activeCount} 条生效</Badge>
        </div>
        <RuleEnableButtons rules={rules} onToggleRule={onToggleRule} />
      </div>
      {rules.length > 0 ? (
        <div className="divide-y divide-hairline border-t border-hairline pt-1.5">
          {rules.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 py-2">
              <DisciplineSwitch
                compact
                label={formatRuleLabel(r, tickerByThesisId)}
                isSelected={r.enabled}
                onChange={() => onToggleRule(r)}
              />
              <span className="font-mono text-xs text-ink-muted">
                {r.enabled ? "已开启" : "已暂停"}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
