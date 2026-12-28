import { getStaticSampleDossier, resolveThesisCurrency, SAMPLE_DOSSIER_SLUGS } from "@kanon/core";
import { buttonVariants, cn } from "@kanon/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SampleDiagnosis } from "./sample-diagnosis";
import { SampleDiscipline } from "./sample-discipline";
import { SampleEvidence } from "./sample-evidence";
import { SampleBusiness, SampleHypotheses } from "./sample-judgement";
import { SAMPLE_META, SAMPLE_SECTION } from "./sample-layout";
import { SampleKpiStrip, SampleMasthead, SamplePoints } from "./sample-opening";
import { SampleTopBar } from "./sample-top-bar";
import { SampleValuation } from "./sample-valuation";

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
    <div className="kanon-workbench min-h-dvh bg-canvas">
      <SampleTopBar activeSlug={slug} />
      <main className="mx-auto max-w-5xl divide-y divide-hairline overflow-hidden bg-surface sm:my-3 sm:rounded-sheet">
        <SampleMasthead sample={sample} />
        <SampleKpiStrip sample={sample} currency={currency} />
        <SamplePoints points={sample.brief.points} />
        <SampleBusiness sample={sample} />
        <SampleHypotheses sample={sample} />
        <SampleEvidence sample={sample} currency={currency} />
        <SampleValuation sample={sample} currency={currency} />
        <SampleDiscipline sample={sample} />
        <SampleDiagnosis sample={sample} />
        <footer
          className={cn(
            SAMPLE_SECTION,
            "flex flex-wrap items-center justify-between gap-x-8 gap-y-5",
          )}
        >
          <p className={cn(SAMPLE_META, "max-w-[42em]")}>
            {`这是一份示例研究，数字取自公开披露和 ${sample.asOfDate} 收盘价，不随行情更新。观点与情景仅用来演示研究方法，不构成投资建议。`}
          </p>
          <Link href="/" prefetch={false} className={buttonVariants({ variant: "primary" })}>
            写一份自己的
          </Link>
        </footer>
      </main>
    </div>
  );
}
