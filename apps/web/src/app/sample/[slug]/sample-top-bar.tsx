import { SAMPLE_DOSSIER_SLUGS } from "@kanon/core";
import { Badge, buttonVariants, cn, KanonMark } from "@kanon/ui";
import { IconArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";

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
