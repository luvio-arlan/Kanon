"use client";

import type { MarketQuoteSnapshot, ThesisDetail } from "@kanon/core";
import { Button, Card } from "@kanon/ui";
import { IconChevronDown, IconColumns3 } from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import {
  COMPARISON_SORT_COLS,
  type ComparisonSortDir,
  type ComparisonSortKey,
} from "../lib/sorting/comparison-sort";
import { PortfolioComparisonRow } from "./portfolio-table-row";

function SortableTh(props: {
  label: string;
  active: boolean;
  dir: ComparisonSortDir;
  onClick: () => void;
}) {
  const iconCls = `transition-transform duration-150 ease-[var(--ease-kanon)] ${props.active ? "text-ink-primary" : "opacity-45"} ${props.active && props.dir === "asc" ? "rotate-180" : ""}`;
  return (
    <th
      aria-sort={props.active ? (props.dir === "asc" ? "ascending" : "descending") : "none"}
      className="whitespace-nowrap px-3 py-3.5 text-right"
    >
      <button
        type="button"
        onClick={props.onClick}
        className="kanon-hit-area inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-medium text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
      >
        <span className={props.active ? "text-ink-primary" : ""}>{props.label}</span>
        <IconChevronDown size={12} stroke={1.5} className={iconCls} />
      </button>
    </th>
  );
}

function TableHeaderBar({
  selectedCount,
  onOpenCompare,
}: {
  selectedCount: number;
  onOpenCompare: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-3.5">
      <div className="text-sm font-medium text-ink-secondary">
        勾选 2–3 只标的并排对比
        <span className="ml-3 hidden text-xs text-ink-muted @3xl:inline">
          J / K 切换行 · Enter 打开档案
        </span>
      </div>
      {selectedCount >= 2 ? (
        <Button variant="primary" size="sm" onClick={onOpenCompare}>
          <IconColumns3 size={15} stroke={1.5} />
          <span className="tabular-nums">{`并排对比 (${selectedCount})`}</span>
        </Button>
      ) : null}
    </div>
  );
}

function ComparisonTableHead({
  sortKey,
  sortDir,
  onSort,
}: {
  sortKey: ComparisonSortKey;
  sortDir: ComparisonSortDir;
  onSort: (k: ComparisonSortKey) => void;
}) {
  return (
    <thead>
      <tr className="bg-muted/50 text-xs font-medium text-ink-muted">
        <th className="whitespace-nowrap px-4 py-3.5">标的与仓位</th>
        <th className="whitespace-nowrap px-3 py-3.5 text-right">现价 / 买点</th>
        <th className="whitespace-nowrap px-3 py-3.5 text-right">中性目标</th>
        {COMPARISON_SORT_COLS.map((c) => (
          <SortableTh
            key={c.key}
            label={c.label}
            active={sortKey === c.key}
            dir={sortDir}
            onClick={() => onSort(c.key)}
          />
        ))}
        <th className="whitespace-nowrap px-4 py-3.5 text-right">操作</th>
      </tr>
    </thead>
  );
}

interface MatrixProps {
  theses: readonly ThesisDetail[];
  selectedIds: readonly string[];
  quotes: Record<string, MarketQuoteSnapshot>;
  focusedIndex: number;
  sort: {
    sortKey: ComparisonSortKey;
    sortDir: ComparisonSortDir;
    onSort: (key: ComparisonSortKey) => void;
  };
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
  onQuickInspect: (thesis: ThesisDetail) => void;
}

export function PortfolioComparisonTable({
  theses,
  selectedIds,
  quotes,
  sort,
  focusedIndex,
  onToggleCompare,
  onOpenCompare,
  onQuickInspect,
}: MatrixProps) {
  const rows = useRef<HTMLTableSectionElement>(null);
  useEffect(() => {
    if (focusedIndex < 0) return;
    rows.current?.rows[focusedIndex]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }, [focusedIndex]);
  return (
    <Card className="overflow-hidden">
      <TableHeaderBar selectedCount={selectedIds.length} onOpenCompare={onOpenCompare} />
      <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto">
        <table aria-label="标的估值对比" className="w-full min-w-[820px] border-collapse text-left">
          <ComparisonTableHead {...sort} />
          <tbody ref={rows}>
            {theses.map((thesis, index) => (
              <PortfolioComparisonRow
                key={thesis.id}
                thesis={thesis}
                focused={index === focusedIndex}
                quote={quotes[thesis.ticker]}
                checked={selectedIds.includes(thesis.id)}
                disableCheck={selectedIds.length >= 3}
                onToggle={() => onToggleCompare(thesis.id)}
                onQuickInspect={onQuickInspect}
              />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
