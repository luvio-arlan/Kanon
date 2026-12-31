import {
  describeMissingOdds,
  formatPct,
  formatSummaryOdds,
  type SamplePoint,
  type StaticSampleDossier,
} from "@kanon/core";
import { cn, formatMoney, formatQuotePrice } from "@kanon/ui";
import { IconArrowDown, IconArrowUpRight } from "@tabler/icons-react";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { SAMPLE_BODY, SAMPLE_ITEM_TITLE, SAMPLE_META, SAMPLE_SECTION } from "./sample-layout";

const FIGURE = "font-figure text-2xl font-medium leading-tight tracking-[-0.03em] tabular-nums";

export function SampleMasthead({ sample }: { sample: StaticSampleDossier }) {
  const { thesis } = sample;
  return (
    <header className={cn(SAMPLE_SECTION, "space-y-8")}>
      <div className="flex items-center gap-4">
        <CompanyMark ticker={thesis.ticker} size={56} />
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-ink-primary">
            {thesis.companyName}
          </h1>
          <p className={cn(SAMPLE_META, "mt-1")}>
            <span className="font-figure tabular-nums">{thesis.ticker}</span> · {thesis.sectorTag} ·
            截至 <span className="font-figure tabular-nums">{sample.asOfDate}</span>
          </p>
        </div>
      </div>
      <p className="max-w-[34em] text-2xl font-medium leading-[1.55] tracking-[-0.02em] text-ink-primary">
        {thesis.convictionSummary}
      </p>
      {sample.secSnapshot ? (
        <a
          href="#sample-comparison"
          className="inline-flex min-h-10 items-center gap-1.5 font-medium text-sm text-ink-primary underline decoration-hairline underline-offset-4 hover:decoration-current"
        >
          对比两期财报 <IconArrowDown aria-hidden size={15} stroke={1.5} />
        </a>
      ) : null}
    </header>
  );
}

type SampleProps = { sample: StaticSampleDossier; currency: string };
export function SampleKpiStrip({ sample, currency }: SampleProps) {
  const { currentPrice, horizonYears, valuation } = sample.thesis;
  const trailingPe = sample.trailingEps ? currentPrice / sample.trailingEps : null;
  const cells = [
    { label: "参考价", value: formatQuotePrice(currentPrice, currency), note: "当日收盘" },
    {
      label: "市盈率",
      value: trailingPe === null ? "—" : `${trailingPe.toFixed(1)}×`,
      note: "过去四季 GAAP 盈利",
    },
    {
      label: `${horizonYears} 年中性目标`,
      value: formatMoney(valuation.base.targetPrice, currency, { maximumFractionDigits: 0 }),
      note: `年化 ${formatPct(valuation.base.cagrPct, 1, { signed: true })}`,
    },
    {
      label: "赔率",
      value: formatSummaryOdds(valuation),
      note: describeMissingOdds(valuation) ?? "中性涨幅 ÷ 悲观跌幅",
    },
  ];
  return (
    <dl aria-label="估值快照" className="grid grid-cols-2 gap-px bg-hairline sm:grid-cols-4">
      {cells.map((cell) => (
        <div key={cell.label} className="bg-surface px-5 py-6 sm:first:pl-10">
          <dt className={SAMPLE_META}>{cell.label}</dt>
          <dd className={cn(FIGURE, "mt-2 text-ink-primary")}>{cell.value}</dd>
          <dd className={cn(SAMPLE_META, "mt-1.5")}>{cell.note}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SamplePoints({ points }: { points: readonly SamplePoint[] }) {
  return (
    <ul aria-label="关键数字" className="grid gap-px bg-hairline sm:grid-cols-2">
      {points.map((point) => (
        <li
          key={point.label}
          className="flex flex-col bg-surface px-5 py-8 sm:px-10 sm:odd:pr-8 sm:even:pl-8"
        >
          <p className={cn(FIGURE, "text-ink-primary")}>{point.value}</p>
          <h2 className={cn(SAMPLE_ITEM_TITLE, "mt-2.5")}>{point.label}</h2>
          <p className={cn(SAMPLE_BODY, "mt-1")}>{point.reading}</p>
          <a
            href={point.source.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              SAMPLE_META,
              "mt-auto inline-flex items-center gap-1 self-start pt-4 underline-offset-4 hover:text-ink-primary hover:underline",
            )}
          >
            {point.source.label}
            <IconArrowUpRight size={13} stroke={1.5} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}
