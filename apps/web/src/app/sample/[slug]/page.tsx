import {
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
  return {
    title: `${sample.thesis.ticker} · ${sample.thesis.companyName} — KANON 示例档案`,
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
    <Card className="p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink-primary">核心假设</h2>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {sample.thesis.hypotheses.length} 项
        </span>
      </div>
      <div className="divide-y divide-hairline border-t border-hairline">
        {sample.thesis.hypotheses.map((h, idx) => (
          <div
            key={h.id}
            className="-mx-6 flex flex-wrap items-baseline justify-between gap-3 px-6 py-3.5 text-xs hover:bg-canvas/45"
          >
            <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
              <span className="shrink-0 font-mono text-ink-muted tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 space-y-0.5">
                <div className="font-medium text-ink-primary">{h.title}</div>
                <p className="leading-relaxed text-ink-secondary">{h.note}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span className="text-ink-muted">{h.threshold}</span>
              <Badge variant={HYP_META[h.status].v}>{HYP_META[h.status].l}</Badge>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SampleValuationCard({
  sample,
  currency,
}: {
  sample: StaticSampleDossier;
  currency: string;
}) {
  const { valuation } = sample.thesis;
  const cases = [
    { label: "悲观", row: valuation.bear, base: false },
    { label: "中性", row: valuation.base, base: true },
    { label: "乐观", row: valuation.bull, base: false },
  ];
  return (
    <Card className="p-6">
      <h2 className="mb-3 text-sm font-semibold text-ink-primary">三情景估值</h2>
      <div className="divide-y divide-hairline border-t border-hairline font-mono text-xs tabular-nums">
        {cases.map(({ label, row, base }) => (
          <div
            key={label}
            className={cn(
              "-mx-6 flex items-center justify-between gap-2 px-6 py-3 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55",
              base && "bg-canvas/40 font-medium",
            )}
          >
            <span className="font-sans text-ink-secondary">{label}</span>
            <span className="text-ink-primary">
              EPS {formatMoney(row.eps, currency)} × {row.peMultiple}× →{" "}
              {formatMoney(row.targetPrice, currency, { maximumFractionDigits: 1 })}{" "}
              <span className={row.cagrPct >= 0 ? "text-status-pass" : "text-status-fail"}>
                ({row.cagrPct >= 0 ? "+" : ""}
                {row.cagrPct}%)
              </span>
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SampleValuationAndSec(p: { sample: StaticSampleDossier; currency: string }) {
  const annuals = p.sample.secSnapshot?.annuals.slice(-4) ?? [];
  const secCurrency = p.sample.secSnapshot?.reportingCurrency ?? p.currency;
  return (
    <section className="grid gap-5 sm:grid-cols-2">
      <SampleValuationCard sample={p.sample} currency={p.currency} />
      {annuals.length > 0 ? (
        <Card className="p-6">
          <h2 className="mb-3 text-sm font-semibold text-ink-primary">SEC 财报事实</h2>
          <div className="divide-y divide-hairline border-t border-hairline font-mono text-xs tabular-nums">
            {annuals.map((a) => (
              <div
                key={a.fiscalYear}
                className="-mx-6 flex items-center justify-between gap-2 px-6 py-3 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/55"
              >
                <span className="text-ink-secondary">{a.fiscalYear}</span>
                <span className="text-ink-primary">
                  营收{" "}
                  {formatMoney(a.revenue, secCurrency, { scale: "B", maximumFractionDigits: 1 })} ·
                  毛利率 {a.grossMarginPct !== null ? `${a.grossMarginPct}%` : "—"}
                </span>
              </div>
            ))}
          </div>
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
