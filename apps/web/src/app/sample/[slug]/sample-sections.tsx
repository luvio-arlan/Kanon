import {
  formatPct,
  formatSummaryOdds,
  SAMPLE_DOSSIER_SLUGS,
  type StaticSampleDossier,
} from "@kanon/core";
import { Badge, buttonVariants, cn, formatMoney, KanonMark } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";

export const SAMPLE_SECTION = "px-5 py-6 sm:px-10 sm:py-8";

export function SampleTopBar({ activeSlug }: { activeSlug: string }) {
  return (
    <header className="kanon-topbar-glass sticky top-0 z-30 border-b border-hairline">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            prefetch={false}
            className="inline-flex items-center gap-2 text-ink-primary transition-opacity hover:opacity-80"
          >
            <KanonMark size={18} accent />
            <span className="text-xs font-semibold tracking-[0.22em]">KANON</span>
            <Badge variant="titanium" className="whitespace-nowrap">
              示例
            </Badge>
          </Link>
          <nav aria-label="切换示例档案" className="hidden items-center gap-1 sm:flex">
            {SAMPLE_DOSSIER_SLUGS.map((s) => (
              <Link
                key={s.toUpperCase()}
                href={`/sample/${s}`}
                aria-current={s === activeSlug ? "page" : undefined}
                className={cn(
                  "rounded-badge px-2 py-1 font-mono text-xs uppercase transition-colors",
                  s === activeSlug
                    ? "bg-muted font-semibold text-ink-primary"
                    : "text-ink-muted hover:text-ink-primary",
                )}
              >
                {s.toUpperCase()}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2.5">
          <ThemeOrbButton />
          <Link
            href="/"
            prefetch={false}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            <span>进入工作台</span>
            <IconArrowUpRight size={14} stroke={1.5} />
          </Link>
        </div>
      </div>
    </header>
  );
}

function SnapshotNote({ asOfDate }: { asOfDate: string }) {
  return (
    <p className="border-t border-hairline px-5 py-2.5 text-xs sm:px-10 text-ink-muted">
      {`以上数字为 ${asOfDate} 的研究快照，不随行情更新；实时价格请在你自己的档案中查看。`}
    </p>
  );
}

export function SampleKpiStrip({
  sample,
  currency,
}: {
  sample: StaticSampleDossier;
  currency: string;
}) {
  const { thesis } = sample;
  const ratio = formatSummaryOdds(thesis.valuation);
  const cagr = thesis.valuation.base.cagrPct;
  const cells = [
    {
      label: "快照参考价",
      val: formatMoney(thesis.currentPrice, currency),
      tone: "text-ink-primary",
    },
    {
      label: `${thesis.horizonYears}Y 中性目标`,
      val: formatMoney(thesis.valuation.base.targetPrice, currency, { maximumFractionDigits: 1 }),
      tone: "text-ink-primary",
    },
    {
      label: "中性年化",
      val: formatPct(cagr, 1, { signed: true }),
      tone: cagr >= 15 ? "text-status-pass" : cagr < 0 ? "text-status-fail" : "text-ink-primary",
    },
    { label: "赔率", val: ratio, tone: "text-ink-primary" },
  ];
  return (
    <section aria-label="估值快照">
      <div className="grid grid-cols-2 gap-px bg-hairline sm:grid-cols-4">
        {cells.map((c) => (
          <div key={c.label} className="bg-surface px-5 py-5 sm:first:pl-10">
            <div className="text-xs text-ink-muted">{c.label}</div>
            <div
              className={cn(
                "mt-1.5 font-figure text-2xl font-light tracking-[-0.03em] tabular-nums",
                c.tone,
              )}
            >
              {c.val}
            </div>
          </div>
        ))}
      </div>
      <SnapshotNote asOfDate={sample.asOfDate} />
    </section>
  );
}
