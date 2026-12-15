import {
  getStaticSampleDossier,
  SAMPLE_DOSSIER_SLUGS,
  type StaticSampleDossier,
} from "@kanon/core";
import { Badge, buttonVariants, Card, cn, formatMoney, KanonMark } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";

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

function SampleTopBar() {
  return (
    <header className="kanon-topbar-glass sticky top-0 z-30 border-b border-hairline">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-6">
        <Link
          href="/"
          prefetch={false}
          className="inline-flex items-center gap-2 text-ink-primary transition-opacity duration-150 ease-[var(--ease-kanon)] hover:opacity-80"
        >
          <KanonMark size={18} accent />
          <span className="text-xs font-semibold tracking-[0.22em]">KANON</span>
          <Badge variant="titanium">示例</Badge>
        </Link>
        <div className="flex items-center gap-2.5">
          <ThemeOrbButton />
          <Link
            href="/"
            prefetch={false}
            className={cn("group", buttonVariants({ variant: "primary", size: "sm" }))}
          >
            <span>进入工作台</span>
            <IconArrowUpRight
              size={14}
              stroke={1.5}
              className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}

function SampleKpiStrip({ sample }: { sample: StaticSampleDossier }) {
  const { thesis } = sample;
  const ratio =
    thesis.valuation.riskRewardRatio !== null
      ? `${thesis.valuation.riskRewardRatio.toFixed(2)}×`
      : "∞";
  const cagr = thesis.valuation.base.cagrPct;
  const cells = [
    { label: "参考价", val: formatMoney(thesis.currentPrice, "USD"), tone: "text-ink-primary" },
    {
      label: `${thesis.horizonYears}Y 中性目标`,
      val: formatMoney(thesis.valuation.base.targetPrice, "USD", { maximumFractionDigits: 1 }),
      tone: "text-ink-primary",
    },
    {
      label: "中性年化",
      val: `${cagr >= 0 ? "+" : ""}${cagr.toFixed(1)}%`,
      tone: cagr >= 15 ? "text-status-pass" : cagr < 0 ? "text-status-fail" : "text-ink-primary",
    },
    { label: "赔率比", val: ratio, tone: "text-accent-coral" },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-2 divide-y divide-hairline sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {cells.map((c) => (
          <div key={c.label} className="px-5 py-4">
            <div className="text-xs text-ink-muted">{c.label}</div>
            <div
              className={cn(
                "mt-1.5 font-mono text-2xl font-light tracking-[-0.03em] tabular-nums",
                c.tone,
              )}
            >
              {c.val}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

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
            className="flex flex-wrap items-baseline justify-between gap-3 py-3.5 text-xs transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45 -mx-6 px-6"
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
              <Badge
                variant={
                  h.status === "validated" ? "pass" : h.status === "warning" ? "warn" : "titanium"
                }
              >
                {h.status === "validated" ? "已验证" : h.status === "warning" ? "预警" : "观察"}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SampleValuationCard({ sample }: { sample: StaticSampleDossier }) {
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
              EPS {formatMoney(row.eps, "USD")} × {row.peMultiple}× →{" "}
              {formatMoney(row.targetPrice, "USD", { maximumFractionDigits: 1 })}{" "}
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

function SampleValuationAndSec({ sample }: { sample: StaticSampleDossier }) {
  const annuals = sample.secSnapshot?.annuals.slice(-4) ?? [];
  return (
    <section className="grid gap-5 sm:grid-cols-2">
      <SampleValuationCard sample={sample} />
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
                  营收 {formatMoney(a.revenue, "USD", { scale: "B", maximumFractionDigits: 1 })} ·
                  毛利率 {a.grossMarginPct ?? "—"}%
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </section>
  );
}

export default async function PublicSampleDossierPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const sample = getStaticSampleDossier(slug);
  if (!sample) notFound();
  const { thesis } = sample;
  return (
    <div className="kanon-ambient-canvas min-h-dvh bg-canvas">
      <SampleTopBar />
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
        <SampleKpiStrip sample={sample} />
        <Card className="space-y-2.5 p-6">
          <p className="text-sm leading-relaxed text-ink-primary">{thesis.convictionSummary}</p>
          {thesis.businessFilter.variantPerception ? (
            <p className="border-t border-hairline pt-2.5 text-xs leading-relaxed text-ink-secondary">
              {thesis.businessFilter.variantPerception}
            </p>
          ) : null}
        </Card>
        <SampleHypothesesSection sample={sample} />
        <SampleValuationAndSec sample={sample} />
      </main>
    </div>
  );
}
