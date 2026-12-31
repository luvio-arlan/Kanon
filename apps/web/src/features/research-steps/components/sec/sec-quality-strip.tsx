"use client";
import { formatPct, type SecAnnualFinancial, type SecQualitySummary } from "@kanon/core";
import { Tooltip } from "@kanon/ui";

function fcfConversionTone(pct: number | null): string {
  if (pct === null) return "text-ink-primary";
  if (pct >= 80) return "text-status-pass";
  if (pct < 50) return "text-status-warn";
  return "text-ink-primary";
}

function formatPctOrDash(value: number | null): string {
  return value !== null ? `${formatPct(value)}` : "—";
}

export function SecQualityStrip({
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
