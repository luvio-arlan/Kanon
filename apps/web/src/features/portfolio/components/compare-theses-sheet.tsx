"use client";

import {
  calculateImpliedExpectations,
  calculateResearchReadiness,
  formatPct,
  formatSummaryOdds,
  formatWeightPct,
  isUntouchedScenarioSet,
  resolveThesisCurrency,
  shortCompanyName,
  summarizeScenarioTargets,
  type ThesisDetail,
} from "@kanon/core";
import { Badge, Button, formatQuotePrice, formatTargetPrice, Sheet } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { oddsBadgeVariant } from "@/shared/components/odds-tone";
import { ValuationGapText } from "@/shared/components/valuation-signals";

export interface CompareThesesSheetProps {
  open: boolean;
  theses: readonly ThesisDetail[];
  onOpenChange: (open: boolean) => void;
  onClearSelection: () => void;
}

interface CompareRowSpec {
  label: string;
  cells: ReadonlyArray<{ id: string; content: ReactNode }>;
}

function CompareRow({ label, cells }: CompareRowSpec) {
  return (
    <tr className="border-t border-hairline align-top transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <th className="w-28 whitespace-nowrap bg-muted/40 px-4 py-3 text-left text-xs font-medium text-ink-muted">
        {label}
      </th>
      {cells.map((cell) => (
        <td key={cell.id} className="px-4 py-3 text-xs leading-relaxed text-ink-primary">
          {cell.content}
        </td>
      ))}
    </tr>
  );
}

function buildPriceAndReturnRows(theses: readonly ThesisDetail[]): CompareRowSpec[] {
  return [
    {
      label: "现价 / 15% 买点",
      cells: theses.map((t) => {
        const exp = calculateImpliedExpectations({ summary: t.valuation });
        const cur = resolveThesisCurrency({ ticker: t.ticker });
        return {
          id: t.id,
          content: (
            <div className="font-figure tabular-nums">
              <div className="font-semibold">{formatQuotePrice(t.valuation.currentPrice, cur)}</div>
              <div className={exp.isBelowHurdle15 ? "text-status-pass" : "text-ink-muted"}>
                15% 买点 {formatTargetPrice(exp.hurdleEntry15, cur)}
              </div>
            </div>
          ),
        };
      }),
    },
    {
      label: "中性目标 / CAGR",
      cells: theses.map((t) => {
        const cur = resolveThesisCurrency({ ticker: t.ticker });
        return {
          id: t.id,
          content: (
            <div className="font-figure tabular-nums">
              <div className="font-semibold">
                {formatTargetPrice(summarizeScenarioTargets(t.valuation).baseTargetPrice, cur)}
              </div>
              <div className="text-ink-secondary">
                {isUntouchedScenarioSet(t.valuation)
                  ? "未设情景"
                  : `${formatPct(t.valuation.base.cagrPct)} / 年`}
              </div>
            </div>
          ),
        };
      }),
    },
  ];
}

function buildNarrativeRows(theses: readonly ThesisDetail[]): CompareRowSpec[] {
  return [
    {
      label: "核心预期差",
      cells: theses.map((t) => ({
        id: t.id,
        content: t.businessFilter.variantPerception || "（待补充）",
      })),
    },
    {
      label: "18M 核心争论",
      cells: theses.map((t) => ({ id: t.id, content: t.businessFilter.keyDebate || "（待补充）" })),
    },
  ];
}

function buildRiskAndReadinessRows(theses: readonly ThesisDetail[]): CompareRowSpec[] {
  return [
    {
      label: "安全边际 / 赔率",
      cells: theses.map((t) => {
        const exp = calculateImpliedExpectations({ summary: t.valuation });
        const ratio = formatSummaryOdds(t.valuation, { explainMissing: true });
        return {
          id: t.id,
          content: (
            <div className="flex flex-wrap items-center gap-1.5 font-figure tabular-nums">
              <ValuationGapText marginPct={exp.marginOfSafetyPct} />
              <Badge variant={oddsBadgeVariant(t.valuation)}>{ratio}</Badge>
            </div>
          ),
        };
      }),
    },
    {
      label: "成熟度 / 仓位",
      cells: theses.map((t) => {
        const r = calculateResearchReadiness(t);
        return {
          id: t.id,
          content: (
            <div className="font-figure tabular-nums">
              <div>
                成熟度 {r.completedCount}/5 ({r.scorePct}%)
              </div>
              <div className="text-ink-secondary">
                权重 {formatWeightPct(t.currentWeightPct)} / 上限{" "}
                {formatWeightPct(t.targetMaxWeightPct)}
              </div>
            </div>
          ),
        };
      }),
    },
  ];
}

function CompareTable({ theses }: { theses: readonly ThesisDetail[] }) {
  const rows = [
    ...buildPriceAndReturnRows(theses),
    ...buildRiskAndReadinessRows(theses),
    ...buildNarrativeRows(theses),
  ];
  return (
    <div className="kanon-surface-specular kanon-scroll-thin kanon-scroll-x overflow-x-auto rounded-panel border border-hairline bg-surface">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-muted/50 text-left text-xs">
            <th className="w-28 px-4 py-3 font-medium text-ink-muted">对比维度</th>
            {theses.map((t) => (
              <th key={t.id} className="px-4 py-3">
                <Link
                  href={`/thesis/${t.id}`}
                  className="group inline-flex items-center gap-2 text-sm font-semibold text-ink-primary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-accent-coral"
                >
                  <CompanyMark ticker={t.ticker} size={28} />
                  <span>{shortCompanyName(t.companyName)}</span>
                  <span className="font-mono text-xs font-normal text-ink-muted">{t.ticker}</span>
                  <IconArrowUpRight
                    size={13}
                    stroke={1.5}
                    className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <CompareRow key={row.label} label={row.label} cells={row.cells} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CompareThesesSheet(props: CompareThesesSheetProps) {
  return (
    <Sheet
      open={props.open}
      onOpenChange={props.onOpenChange}
      size="lg"
      title={`横向对比 · ${props.theses.length} 只`}
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={props.onClearSelection}>
            清空已选
          </Button>
          <Button variant="outline" size="sm" onClick={() => props.onOpenChange(false)}>
            关闭
          </Button>
        </div>
      }
    >
      <CompareTable theses={props.theses} />
    </Sheet>
  );
}
