"use client";

import {
  analyzeSecForensics,
  analyzeSecQuality,
  formatPct,
  type SecAnnualFinancial,
  type SecQualitySummary,
  type SecQuarterlyFinancial,
} from "@kanon/core";
import {
  Badge,
  Card,
  KANON_LENS_VARIANTS,
  type SecChartDatum,
  SegmentedTabs,
  segmentedPanelProps,
  Tooltip,
  useFirstPaintInitial,
} from "@kanon/ui";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ForensicScorecardStrip } from "./sec/forensic-scorecard-strip";
import { type RestatementMarker, SecTableGrid } from "./sec/sec-annual-grid";
import { SecForensicsView, SecQuarterliesTable } from "./sec-forensics-views";

const SecFinancialChart = dynamic(
  () => import("@kanon/ui/charts").then((mod) => mod.SecFinancialChart),
  {
    ssr: false,
    loading: () => <div aria-hidden="true" className="kanon-shimmer m-5 h-52 rounded-panel" />,
  },
);

type DisplayMode = "table" | "quarters" | "chart" | "forensics";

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

function fcfConversionTone(pct: number | null): string {
  if (pct === null) return "text-ink-primary";
  if (pct >= 80) return "text-status-pass";
  if (pct < 50) return "text-status-warn";
  return "text-ink-primary";
}

function formatPctOrDash(value: number | null): string {
  return value !== null ? `${formatPct(value)}` : "—";
}

function SecQualityStrip({
  quality,
  annuals,
}: {
  quality: SecQualitySummary;
  annuals: readonly SecAnnualFinancial[];
}) {
  const latestYear = annuals.at(-1)?.fiscalYear ?? "";
  const span = `${annuals[0]?.fiscalYear ?? ""}–${latestYear}`;
  const cells = [
    { label: `营收复合增速 · ${span}`, value: quality.revenueCagrPct, tone: "text-ink-primary" },
    { label: `均值毛利率 · ${span}`, value: quality.avgGrossMarginPct, tone: "text-ink-primary" },
    {
      label: `FCF 转化率 · ${quality.fcfConversionPeriod ?? span}`,
      value: quality.fcfConversionPct,
      tone: fcfConversionTone(quality.fcfConversionPct),
      title: "累计自由现金流 ÷ 累计净利润；≥80% 视为利润含金量充足，<50% 需核查资本开支与营运资本",
    },
    {
      label: `CapEx 强度 · ${latestYear}`,
      value: quality.capexIntensityPct,
      tone: "text-ink-secondary",
      title: "最新财年资本开支 ÷ 营业收入",
    },
  ];
  return (
    <div className="grid grid-cols-2 divide-x divide-hairline border-b border-hairline bg-canvas/45 font-figure text-xs tabular-nums @md:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="px-6 py-4">
          <Tooltip content={c.title}>
            <div className="font-sans text-ink-muted">{c.label}</div>
          </Tooltip>
          <div className={`mt-1 text-base font-medium ${c.tone}`}>{formatPctOrDash(c.value)}</div>
        </div>
      ))}
    </div>
  );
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
    mode === "chart" ? (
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
            {props.quality.qualityLabel}
          </Badge>
        ) : null}
        {props.flagCount > 0 ? (
          <button
            type="button"
            onClick={() => props.onMode("forensics")}
            className="cursor-pointer"
          >
            <Badge variant="warn">{props.flagCount} 项提示</Badge>
          </button>
        ) : null}
      </div>
      <SegmentedTabs
        ariaLabel="财务数据"
        layoutId={`sec-view-${props.title}`}
        value={props.mode}
        onChange={props.onMode}
        items={[
          { id: "table", label: "年度" },
          { id: "quarters", label: "季度", count: props.quarterCount || undefined },
          { id: "chart", label: "趋势" },
          { id: "forensics", label: "法证" },
        ]}
      />
    </div>
  );
}

export function SecAnnualsTable({
  annuals,
  quarterlies = [],
  restatements = [],
  currentPrice,
  title = "SEC 多年度基本面质量轨迹",
}: {
  annuals: readonly SecAnnualFinancial[];
  quarterlies?: readonly SecQuarterlyFinancial[];
  restatements?: readonly RestatementMarker[];
  currentPrice?: number;
  title?: string;
}) {
  const [mode, setMode] = useState<DisplayMode>("table");
  const quality = useMemo(() => analyzeSecQuality(annuals), [annuals]);
  const forensics = useMemo(
    () => analyzeSecForensics(annuals, quarterlies),
    [annuals, quarterlies],
  );
  const chartData = useMemo(() => toChartData(annuals), [annuals]);
  if (annuals.length === 0) return null;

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
      {quality ? <SecQualityStrip quality={quality} annuals={annuals} /> : null}
      <ForensicScorecardStrip annuals={annuals} currentPrice={currentPrice} />
      <div {...segmentedPanelProps(`sec-view-${title}`, mode)}>
        <SecTabContent
          mode={mode}
          annuals={annuals}
          quarterlies={quarterlies}
          chartData={chartData}
          forensics={forensics}
          restatements={restatements}
        />
      </div>
    </Card>
  );
}
