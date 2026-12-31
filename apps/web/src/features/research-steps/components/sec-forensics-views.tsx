"use client";

import {
  type ForensicRedFlag,
  formatFinancialChange,
  quarterlyChanges,
  type SecForensicReport,
  type SecQuarterlyFinancial,
} from "@kanon/core";
import { Badge, formatMoney, ProvenancePopover, ReadinessRing } from "@kanon/ui";
import { IconAlertTriangle, IconShieldCheck } from "@tabler/icons-react";
import {
  buildForensicCells,
  type ForensicCellTone,
  financialTone,
  formatCompact,
  formatPct,
} from "../lib/forensic-cells";

function MetricCell({
  label,
  value,
  tone = "primary",
  formula,
}: {
  label: string;
  value: string;
  tone?: ForensicCellTone;
  formula?: string;
}) {
  const toneMap = {
    pass: "text-status-pass",
    warn: "text-status-warn",
    muted: "text-ink-secondary",
    primary: "text-ink-primary",
  };
  return (
    <div className="px-4 py-3">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className={`mt-1 font-figure text-sm font-semibold tabular-nums ${toneMap[tone]}`}>
        <ProvenancePopover sourceLabel="SEC XBRL 法证" formula={formula ?? label}>
          <span>{value}</span>
        </ProvenancePopover>
      </div>
    </div>
  );
}

function ForensicFlagList({
  flags,
  partial,
}: {
  flags: readonly ForensicRedFlag[];
  partial: boolean;
}) {
  if (flags.length === 0 && partial) {
    return <p className="text-xs text-ink-secondary">已有数据未触发提示，仍有项目尚待核验。</p>;
  }
  if (flags.length === 0) {
    return (
      <div className="flex items-center gap-2 text-xs text-status-pass">
        <IconShieldCheck size={15} stroke={1.5} />
        <span>本次核验未发现股本、现金流、存货或应收账款异常。</span>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {flags.map((flag) => (
        <div
          key={flag.id}
          className={`flex items-start gap-2.5 rounded-control border border-hairline border-l-2 bg-muted/45 px-3.5 py-2.5 text-xs ${
            flag.severity === "fail" ? "border-l-status-fail" : "border-l-status-warn"
          }`}
        >
          <IconAlertTriangle
            size={15}
            stroke={1.5}
            className={
              flag.severity === "fail"
                ? "mt-0.5 shrink-0 text-status-fail"
                : "mt-0.5 shrink-0 text-status-warn"
            }
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink-primary">{flag.label}</span>
              <Badge variant={flag.severity === "fail" ? "fail" : "warn"}>
                {flag.severity === "fail" ? "高关注" : "留意"}
              </Badge>
            </div>
            <p className="mt-1 leading-relaxed text-ink-secondary">{flag.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function gradeBadgeTone(grade: SecForensicReport["forensicGrade"]) {
  if (grade === "fortress" || grade === "compounder") return "pass" as const;
  if (grade === "watch") return "warn" as const;
  return "fail" as const;
}

export function SecForensicsView({ report }: { report: SecForensicReport }) {
  const cells = buildForensicCells(report);
  return (
    <div className="divide-y divide-hairline">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/25 px-5 py-3">
        <div className="flex items-center gap-3">
          <ReadinessRing
            scorePct={report.forensicScore}
            size={30}
            label={`${report.forensicScore}`}
          />
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink-primary">年度盈利质量评级</span>
            <Badge variant={gradeBadgeTone(report.forensicGrade)}>
              {report.forensicGradeLabel}
            </Badge>
          </div>
        </div>
        {report.rdIntensityPct !== null ? (
          <span className="font-figure text-xs text-ink-secondary tabular-nums">
            研发强度 {formatPct(report.rdIntensityPct)}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-hairline @md:grid-cols-3">
        {cells.map((c) => (
          <MetricCell key={c.label} label={c.label} value={c.value} tone={c.tone} />
        ))}
      </div>
      <div className="px-5 py-4">
        <ForensicFlagList flags={report.redFlags} partial={report.unavailableChecks.length > 0} />
        {report.unavailableChecks.length > 0 ? (
          <p className="mt-3 text-xs text-ink-muted">
            数据不足未能核验：{report.unavailableChecks.join("、")}。未亮红旗不代表已通过。
          </p>
        ) : null}
      </div>
    </div>
  );
}

function QuarterlyRow({ change }: { change: ReturnType<typeof quarterlyChanges>[number] }) {
  const { row: q, basis } = change;
  const revClass = financialTone(q.revenueYoYPct);
  const gmClass = financialTone(q.grossMarginYoYBps, "text-status-warn");
  const gmDelta = formatFinancialChange({ key: "grossMarginPct", delta: q.grossMarginYoYBps });
  const revDelta = formatFinancialChange({ key: "revenue", delta: q.revenueYoYPct });
  return (
    <tr className="border-t border-hairline transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55">
      <th scope="row" className="px-5 py-2.5 text-left font-semibold text-ink-primary">
        {q.periodLabel}
        {basis === "snapshot" ? (
          <span className="ml-1 text-xs font-normal text-ink-muted">快照</span>
        ) : null}
      </th>
      <td className="px-3 py-2.5 text-right text-ink-primary">{formatCompact(q.revenue)}</td>
      <td className={`px-3 py-2.5 text-right ${revClass}`}>{revDelta}</td>
      <td className="px-3 py-2.5 text-right text-ink-primary">{formatPct(q.grossMarginPct)}</td>
      <td className={`px-3 py-2.5 text-right ${gmClass}`}>{gmDelta}</td>
      <td className="px-5 py-2.5 text-right font-medium text-ink-primary">
        {formatMoney(q.dilutedEps, "USD")}
      </td>
    </tr>
  );
}

export function SecQuarterliesTable({
  quarterlies,
}: {
  quarterlies: readonly SecQuarterlyFinancial[];
}) {
  if (quarterlies.length === 0) {
    return (
      <div className="px-5 py-8 text-center text-xs text-ink-muted">
        — 暂无单季数据。可点击「同步 SEC」查找近 8 个季度的披露记录。
      </div>
    );
  }
  const rows = quarterlyChanges(quarterlies);
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
      <table className="w-full min-w-[580px] border-collapse font-figure text-xs tabular-nums">
        <caption className="caption-bottom px-5 py-3 text-left font-sans text-xs leading-relaxed text-ink-muted">
          同比按两期表内值计算。
          {rows.some((change) => change.basis === "snapshot")
            ? "标「快照」的行沿用已存同比，缺少上年同期原值。"
            : null}
          — 表示缺少可比数据或基期为零。
        </caption>
        <thead>
          <tr className="bg-muted/45 font-sans text-ink-muted">
            <th className="px-5 py-2.5 text-left font-medium">季度</th>
            <th className="px-3 py-2.5 text-right font-medium">单季营收</th>
            <th className="px-3 py-2.5 text-right font-medium">营收同比</th>
            <th className="px-3 py-2.5 text-right font-medium">单季毛利率</th>
            <th className="px-3 py-2.5 text-right font-medium">毛利同比变动</th>
            <th className="px-5 py-2.5 text-right font-medium">单季 EPS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((change) => (
            <QuarterlyRow key={change.row.periodLabel} change={change} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
