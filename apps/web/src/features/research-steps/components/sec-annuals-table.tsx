"use client";

import {
  analyzeSecForensics,
  analyzeSecQuality,
  type SecAnnualFinancial,
  type SecQualitySummary,
  type SecQuarterlyFinancial,
  type SecSnapshot,
} from "@kanon/core";
import {
  Badge,
  Card,
  KANON_LENS_VARIANTS,
  type SecChartDatum,
  SegmentedTabs,
  segmentedPanelProps,
  useFirstPaintInitial,
} from "@kanon/ui";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { PeriodComparison } from "@/shared/components/financial/period-comparison";
import { ForensicScorecardStrip } from "./sec/forensic-scorecard-strip";
import { type RestatementMarker, SecTableGrid } from "./sec/sec-annual-grid";
import { SecQualityStrip } from "./sec/sec-quality-strip";
import { SecForensicsView, SecQuarterliesTable } from "./sec-forensics-views";

const SecFinancialChart = dynamic(
  () => import("@kanon/ui/charts").then((mod) => mod.SecFinancialChart),
  {
    ssr: false,
    loading: () => <div aria-hidden="true" className="kanon-shimmer m-5 h-52 rounded-panel" />,
  },
);

type DisplayMode = "compare" | "table" | "quarters" | "chart" | "forensics";

function toChartData(annuals: readonly SecAnnualFinancial[]): SecChartDatum[] {
  return annuals.map((row) => ({
    fiscalYear: row.fiscalYear,
    revenueBillions: row.revenue !== null ? Number((row.revenue / 1e9).toFixed(2)) : null,
    fcfBillions: row.freeCashFlow !== null ? Number((row.freeCashFlow / 1e9).toFixed(2)) : null,
    grossMarginPct: row.grossMarginPct,
    dilutedEps: row.dilutedEps,
  }));
}

function gradeBadgeVariant(grade: SecQualitySummary["qualityGrade"]) {
  if (grade === "compounder") return "pass" as const;
  if (grade === "capital_intensive") return "titanium" as const;
  if (grade === "cyclical") return "warn" as const;
  return "default" as const;
}

function SecTabContent({
  mode,
  annuals,
  quarterlies,
  chartData,
  forensics,
  restatements,
}: {
  mode: DisplayMode;
  annuals: readonly SecAnnualFinancial[];
  quarterlies: readonly SecQuarterlyFinancial[];
  chartData: SecChartDatum[];
  forensics: ReturnType<typeof analyzeSecForensics>;
  restatements: readonly RestatementMarker[];
}) {
  const inner =
    mode === "forensics" && !forensics ? (
      <p className="p-6 text-sm text-ink-secondary">— 缺少可比财报，暂时无法进行法证检查。</p>
    ) : mode === "chart" ? (
      <SecFinancialChart data={chartData} />
    ) : mode === "quarters" ? (
      <SecQuarterliesTable quarterlies={quarterlies} />
    ) : mode === "forensics" && forensics ? (
      <SecForensicsView report={forensics} />
    ) : (
      <SecTableGrid annuals={annuals} restatements={restatements} />
    );
  const initial = useFirstPaintInitial(mode);
  return (
    <motion.div
      key={mode}
      variants={KANON_LENS_VARIANTS}
      initial={initial}
      animate="center"
      className="min-h-[220px]"
    >
      {inner}
    </motion.div>
  );
}

function SecTableHeader(props: {
  title: string;
  mode: DisplayMode;
  quality: SecQualitySummary | null;
  flagCount: number;
  quarterCount: number;
  onMode: (m: DisplayMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="text-reading font-semibold tracking-[-0.015em] text-ink-primary">
          {props.title}
        </h3>
        {props.quality ? (
          <Badge variant={gradeBadgeVariant(props.quality.qualityGrade)}>
            年度 · {props.quality.qualityLabel}
          </Badge>
        ) : null}
        {props.flagCount > 0 ? (
          <button
            type="button"
            onClick={() => props.onMode("forensics")}
            className="cursor-pointer"
          >
            <Badge variant="warn">年度 {props.flagCount} 项提示</Badge>
          </button>
        ) : null}
      </div>
      <SegmentedTabs
        ariaLabel="财务数据"
        layoutId={`sec-view-${props.title}`}
        value={props.mode}
        onChange={props.onMode}
        items={[
          { id: "compare", label: "两期对比" },
          { id: "table", label: "年度" },
          { id: "quarters", label: "季度", count: props.quarterCount || undefined },
          { id: "chart", label: "趋势" },
          { id: "forensics", label: "法证" },
        ]}
      />
    </div>
  );
}

interface SecAnnualsTableProps {
  snapshot: SecSnapshot;
  onAsk?: (question: string) => void;
  restatements?: readonly RestatementMarker[];
  currentPrice?: number;
  title?: string;
}

export function SecAnnualsTable(p: SecAnnualsTableProps) {
  const {
    snapshot,
    onAsk,
    restatements = [],
    currentPrice,
    title = "SEC 多年度基本面质量轨迹",
  } = p;
  const { annuals, quarterlies } = snapshot;
  const [mode, setMode] = useState<DisplayMode>(
    annuals.length >= 2 || quarterlies.length >= 2 ? "compare" : "table",
  );
  const quality = useMemo(() => analyzeSecQuality(annuals), [annuals]);
  const forensics = useMemo(
    () => analyzeSecForensics(annuals, quarterlies),
    [annuals, quarterlies],
  );
  const chartData = useMemo(() => toChartData(annuals), [annuals]);
  if (!annuals.length && !quarterlies.length) return null;

  return (
    <Card className="overflow-hidden">
      <SecTableHeader
        title={title}
        mode={mode}
        quality={quality}
        flagCount={forensics?.redFlags.length ?? 0}
        quarterCount={quarterlies.length}
        onMode={setMode}
      />
      {quality && mode !== "compare" && mode !== "quarters" ? (
        <SecQualityStrip quality={quality} annuals={annuals} />
      ) : null}
      {mode === "table" ? (
        <ForensicScorecardStrip annuals={annuals} currentPrice={currentPrice} />
      ) : null}
      <div {...segmentedPanelProps(`sec-view-${title}`, mode)}>
        {mode === "compare" ? (
          <PeriodComparison snapshot={snapshot} onAsk={onAsk} />
        ) : (
          <SecTabContent
            mode={mode}
            {...{ annuals, quarterlies, chartData, forensics, restatements }}
          />
        )}
      </div>
    </Card>
  );
}
