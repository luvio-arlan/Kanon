"use client";

import {
  type ComparisonSource,
  compareFinancialPeriods,
  type FinancialComparison,
  financialPeriods,
  previousFinancialPeriod,
} from "@kanon/core";
import { ActionMenu, AgentStaves, Button, SegmentedTabs } from "@kanon/ui";
import { IconArrowRight, IconChevronDown, IconCopy } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { comparisonText } from "./comparison-format";
import { ComparisonTable } from "./comparison-table";

type Mode = "annual" | "yoy" | "qoq" | "custom";
type Selection = { mode: Mode; from?: string; to?: string };
type Period = ReturnType<typeof financialPeriods>[number];

function PeriodPicker(p: {
  label: string;
  periods: Period[];
  value: string;
  onSelect: (value: string) => void;
}) {
  return (
    <ActionMenu
      ariaLabel={`${p.label} ${p.value}`}
      placement="bottom start"
      triggerClassName="h-8 gap-1 px-2 text-xs tabular-nums @md:px-3 @md:text-sm"
      trigger={
        <>
          <span>{p.value}</span>
          <IconChevronDown size={13} stroke={1.5} className="kanon-chevron" />
        </>
      }
      items={[...p.periods].reverse().map((row) => ({
        id: row.label,
        label: row.label,
        description: row.end,
        selected: row.label === p.value,
        onSelect: () => p.onSelect(row.label),
      }))}
    />
  );
}

function periodOptions(sec: ComparisonSource, s: Selection) {
  const annual = s.mode === "annual";
  const rows = financialPeriods(sec, annual ? "annual" : "quarter");
  const ends = rows.filter((e) => rows.some((a) => a.basis === e.basis && a.index < e.index));
  const end = ends.find((e) => e.label === s.to) ?? ends.at(-1);
  const starts = rows.filter((a) => end && a.index < end.index && a.basis === end.basis);
  const suggested = end
    ? previousFinancialPeriod(end.label, s.mode === "qoq" ? "quarter" : "year")
    : null;
  const fixed = s.mode === "yoy" || s.mode === "qoq";
  const from = fixed
    ? suggested
    : (starts.find((a) => a.label === s.from)?.label ?? starts.at(-1)?.label);
  return {
    ends,
    starts,
    from,
    to: end?.label,
    report: end && from ? compareFinancialPeriods(sec, from, end.label) : null,
  };
}

async function copyComparison(ticker: string, report: FinancialComparison) {
  try {
    await navigator.clipboard.writeText(comparisonText(ticker, report));
    toast.success("已复制两期数值、变动与出处，可粘贴到表格");
  } catch {
    toast.error("无法写入剪贴板，请选中表格复制");
  }
}

function ReportLead(p: {
  ticker: string;
  report: FinancialComparison;
  onAsk?: (question: string) => void;
}) {
  const { report, ticker, onAsk } = p;
  const query = `对比 ${report.from} 与 ${report.to} 的营收、毛利率、净利润与经营现金流。哪些变化需要回到原文核对？请区分已披露的事实、测算与缺口。`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 @lg:px-6">
      <div role="status" className="min-w-0 flex-[1_1_300px]">
        <p className="text-sm font-semibold leading-relaxed text-ink-primary">{report.finding}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{report.nextCheck}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="xs" onClick={() => void copyComparison(ticker, report)}>
          <IconCopy size={14} stroke={1.5} />
          <span>复制表格</span>
        </Button>
        {onAsk ? (
          <Button variant="outline" size="xs" onClick={() => onAsk(query)}>
            <AgentStaves size={14} />
            <span>追问这两期</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

const choices = [
  { id: "annual", label: "年度对比" },
  { id: "yoy", label: "单季同比" },
  { id: "qoq", label: "单季环比" },
  { id: "custom", label: "自选单季" },
] as const;

function PeriodControls({
  state: s,
  set,
  options,
}: {
  state: Selection;
  set: (s: Selection) => void;
  options: ReturnType<typeof periodOptions>;
}) {
  const { from, to, ends, starts } = options;
  return from && to ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <PeriodPicker
        label="选择基期"
        periods={starts}
        value={from}
        onSelect={(value) =>
          set({ mode: s.mode === "annual" ? "annual" : "custom", from: value, to })
        }
      />
      <IconArrowRight size={14} stroke={1.5} className="text-ink-muted" />
      <PeriodPicker
        label="选择对比期"
        periods={ends}
        value={to}
        onSelect={(value) => set({ ...s, to: value })}
      />
    </div>
  ) : null;
}

export function PeriodComparison(p: {
  snapshot: ComparisonSource;
  sample?: boolean;
  onAsk?: (question: string) => void;
}) {
  const { snapshot, onAsk } = p;
  const [s, set] = useState<Selection>({
    mode: !p.sample && snapshot.annuals.length > 1 ? "annual" : "yoy",
  });
  const options = periodOptions(snapshot, s);
  const { from, to, report } = options;
  const onMode = (mode: Mode) =>
    set({
      mode,
      to: mode === "annual" ? undefined : to,
      from: mode === "custom" ? (from ?? undefined) : undefined,
    });
  return (
    <section aria-label="对比期间" className="@container">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 @lg:px-6">
        <SegmentedTabs
          selectionOnly
          ariaLabel="对比口径"
          layoutId="financial-period-frequency"
          items={choices}
          value={s.mode}
          onChange={onMode}
          className="[&_button]:px-2 [&_button]:text-xs @lg:[&_button]:px-3"
        />
        <PeriodControls state={s} set={set} options={options} />
      </div>
      {report ? (
        <>
          <ReportLead ticker={snapshot.ticker} report={report} onAsk={onAsk} />
          <ComparisonTable report={report} />
        </>
      ) : (
        <p role="status" className="px-4 pb-5 text-sm leading-relaxed text-ink-secondary @lg:px-6">
          {from && to
            ? `— 缺少可比的 ${from} 与 ${to} 数据。${p.sample ? "请改选其他期间。" : "请改选期间或同步 SEC。"}`
            : p.sample
              ? "— 样例未包含两期可比数据。"
              : "— 需要至少两期同口径财报。请先同步 SEC，或手动补充年度数据。"}
        </p>
      )}
    </section>
  );
}
