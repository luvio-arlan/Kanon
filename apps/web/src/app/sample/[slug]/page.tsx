import {
  formatPct,
  getStaticSampleDossier,
  resolveThesisCurrency,
  SAMPLE_DOSSIER_SLUGS,
  type StaticSampleDossier,
} from "@kanon/core";
import { Badge, Card, cn, formatMoney } from "@kanon/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SampleKpiStrip, SampleTopBar } from "./sample-sections";

export const dynamic = "force-static";

export const dynamicParams = false;
export function generateStaticParams() {
  return SAMPLE_DOSSIER_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const sample = getStaticSampleDossier((await params).slug);
  if (!sample) return { title: "示例档案 — KANON 卡农" };
  const title = `${sample.thesis.ticker} · ${sample.thesis.companyName} — KANON 示例档案`;
  const url = `/sample/${sample.slug}`;
  const description = `${sample.asOfDate} 研究快照 · 核心假设与 ${sample.thesis.horizonYears} 年三情景估值`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "article" },
    twitter: { card: "summary", title, description },
    robots: { index: true, follow: true },
  };
}

const HYP_META = {
  validated: { v: "pass" as const, l: "已验证" },
  warning: { v: "warn" as const, l: "预警" },
  watching: { v: "titanium" as const, l: "观察" },
  invalidated: { v: "warn" as const, l: "证伪" },
};

function SampleHypothesesSection({ sample }: { sample: StaticSampleDossier }) {
  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink-primary">
          核心假设 · {sample.thesis.horizonYears} 年视角
        </h2>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {sample.thesis.hypotheses.length} 项
        </span>
      </div>
      <div className="divide-y divide-hairline border-t border-hairline">
        {sample.thesis.hypotheses.map((h, idx) => (
          <div
            key={h.id}
            className="flex flex-wrap items-baseline justify-between gap-3 py-3.5 text-xs hover:bg-canvas/45"
          >
            <div className="flex min-w-0 basis-full items-baseline sm:flex-1 gap-2.5">
              <span className="shrink-0 font-mono text-ink-muted tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 space-y-0.5">
                <div className="font-medium text-ink-primary">{h.title}</div>
                <p className="leading-relaxed text-ink-secondary">{h.note}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span className="text-ink-muted">
                {h.metricLabel} {h.threshold}
              </span>
              <Badge variant={HYP_META[h.status].v}>{HYP_META[h.status].l}</Badge>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

type SampleProps = { sample: StaticSampleDossier; currency: string };
function SampleValuationCard({ sample, currency }: SampleProps) {
  const { valuation } = sample.thesis;
  const cases = [
    { label: "悲观", row: valuation.bear, base: false },
    { label: "中性", row: valuation.base, base: true },
    { label: "乐观", row: valuation.bull, base: false },
  ];
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="mb-3 text-sm font-semibold text-ink-primary">三情景估值</h2>
      <table className="w-full text-right text-xs tabular-nums">
        <caption className="pb-3 text-left text-ink-muted">模型测算 · 以快照参考价为基准</caption>
        <thead className="text-ink-secondary">
          <tr>
            <th scope="col" className="text-left">
              情景
            </th>
            <th scope="col">EPS</th>
            <th scope="col">PE</th>
            <th scope="col">目标价</th>
            <th scope="col">{sample.thesis.horizonYears} 年年化</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {cases.map(({ label, row, base }) => (
            <tr
              key={label}
              className={cn(
                "border-t border-hairline hover:bg-canvas/55",
                base && "bg-canvas/40 font-medium",
              )}
            >
              <th scope="row" className="py-3 text-left font-sans font-normal text-ink-secondary">
                {label}
              </th>
              <td>{formatMoney(row.eps, currency)}</td>
              <td>{row.peMultiple}×</td>
              <td>{formatMoney(row.targetPrice, currency, { maximumFractionDigits: 1 })}</td>
              <td className={row.cagrPct >= 0 ? "text-status-pass" : "text-status-fail"}>
                {formatPct(row.cagrPct, 1, { signed: true })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function SampleValuationAndSec(p: { sample: StaticSampleDossier; currency: string }) {
  const annuals = p.sample.secSnapshot?.annuals.slice(-4) ?? [];
  const secCurrency = p.sample.secSnapshot?.reportingCurrency ?? p.currency;
  const amount = (v: number | null) =>
    v == null ? "— 缺数据" : formatMoney(v, secCurrency, { scale: "B", maximumFractionDigits: 1 });
  return (
    <section className="grid gap-5 md:grid-cols-2">
      <SampleValuationCard sample={p.sample} currency={p.currency} />
      {annuals.length > 0 ? (
        <Card className="p-4 sm:p-6">
          <h2 className="mb-3 text-sm font-semibold text-ink-primary">年度财报 · 示例快照</h2>
          <table className="w-full text-right text-xs tabular-nums">
            <caption className="pb-3 text-left text-ink-muted">
              SEC 样例 · 十亿 {secCurrency} · 自由现金流为 FCF
            </caption>
            <thead className="text-ink-secondary">
              <tr>
                <th scope="col" className="text-left">
                  财年
                </th>
                <th scope="col">营收</th>
                <th scope="col">毛利率</th>
                <th scope="col">FCF</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {annuals.map((a) => (
                <tr key={a.fiscalYear} className="border-t border-hairline">
                  <th scope="row" className="py-2 text-left font-normal text-ink-secondary">
                    {a.fiscalYear}
                  </th>
                  <td>{amount(a.revenue)}</td>
                  <td>{a.grossMarginPct == null ? "— 缺数据" : formatPct(a.grossMarginPct)}</td>
                  <td>{amount(a.freeCashFlow)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </section>
  );
}

export default async function PublicSampleDossierPage(p: { params: Promise<{ slug: string }> }) {
  const { slug } = await p.params;
  const sample = getStaticSampleDossier(slug);
  if (!sample) notFound();
  const { thesis } = sample;
  const currency = resolveThesisCurrency({
    ticker: thesis.ticker,
    secReportingCurrency: sample.secSnapshot?.reportingCurrency,
  });
  return (
    <div className="kanon-ambient-canvas min-h-dvh bg-canvas">
      <SampleTopBar activeSlug={slug} />
      <main className="mx-auto max-w-4xl space-y-6 px-6 py-8 sm:py-10">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-ink-primary">
              {thesis.companyName}
            </h1>
            <span className="font-mono text-sm font-medium text-ink-secondary tabular-nums">
              {thesis.ticker}
            </span>
          </div>
          <div className="font-mono text-xs text-ink-muted tabular-nums">
            {thesis.sectorTag} · 数据截止 {sample.asOfDate}
          </div>
        </div>
        <SampleKpiStrip sample={sample} currency={currency} />
        <Card className="space-y-2.5 p-6">
          <p className="text-sm leading-relaxed text-ink-primary">{thesis.convictionSummary}</p>
          {thesis.businessFilter.variantPerception ? (
            <p className="border-t border-hairline pt-2.5 text-xs leading-relaxed text-ink-secondary">
              {thesis.businessFilter.variantPerception}
            </p>
          ) : null}
        </Card>
        <SampleHypothesesSection sample={sample} />
        <SampleValuationAndSec sample={sample} currency={currency} />
      </main>
    </div>
  );
}
