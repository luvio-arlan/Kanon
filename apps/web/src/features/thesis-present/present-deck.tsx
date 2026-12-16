"use client";

import { Button, KANON_STEP_VARIANTS, KANON_TRANSITION_FAST, KanonMark, Kbd } from "@kanon/ui";
import { IconArrowLeft, IconArrowRight, IconPrinter, IconX } from "@tabler/icons-react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { syncSlideQuery, usePresentKeyboard } from "./present-keyboard";
import {
  type PresentSlideData,
  SlideConclusion,
  SlideHypotheses,
  SlideValuation,
} from "./present-slide";
import { SlideExit, SlideGuidance, SlideRedline } from "./present-slide-intel";

const SLIDE_TITLES = [
  "综合结论",
  "三情景估值",
  "核心假设",
  "跨期披露变动",
  "指引信誉",
  "离场条件",
] as const;

function PresentHeader(p: { ticker: string; index: number; exitHref: string }) {
  return (
    <header className="no-print kanon-topbar-glass sticky top-0 z-10 flex h-14 items-center justify-between border-b border-hairline px-6">
      <div className="flex items-center gap-3">
        <KanonMark size={16} accent />
        <span className="font-mono text-xs font-semibold tracking-wider text-ink-primary">
          {p.ticker}
        </span>
        <span className="font-mono text-xs tabular-nums text-ink-muted">
          {p.index + 1} / {SLIDE_TITLES.length} · {SLIDE_TITLES[p.index]}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <ThemeOrbButton />
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <IconPrinter size={15} stroke={1.5} />
          <span>打印</span>
        </Button>
        <Link
          href={p.exitHref}
          aria-label="退出投委会演示"
          className="inline-flex h-8 items-center gap-1.5 rounded-control border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary shadow-button transition-all duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary"
        >
          <IconX size={14} stroke={1.5} />
          <span>退出</span>
          <Kbd className="hidden sm:inline-flex">Esc</Kbd>
        </Link>
      </div>
    </header>
  );
}

function SlideTabPill(p: { title: string; idx: number; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={p.onSelect}
      aria-current={p.active ? "page" : undefined}
      className={`relative cursor-pointer rounded-item px-2.5 py-1 text-xs transition-colors duration-150 ease-[var(--ease-kanon)] ${
        p.active ? "font-medium text-ink-primary" : "text-ink-muted hover:text-ink-primary"
      }`}
    >
      {p.active ? (
        <motion.span
          layoutId="present-slide-pill"
          transition={KANON_TRANSITION_FAST}
          className="absolute inset-0 rounded-item border border-hairline/80 bg-surface shadow-button"
        />
      ) : null}
      <span className="relative z-[1] font-mono tabular-nums">
        {p.idx + 1}. <span className="font-sans">{p.title}</span>
      </span>
    </button>
  );
}

function PresentFooter(p: {
  index: number;
  onSelect: (i: number) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <footer className="no-print kanon-topbar-glass sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-6 py-3">
      <div className="flex flex-wrap items-center gap-1 rounded-control border border-hairline bg-muted/75 p-1 shadow-input">
        {SLIDE_TITLES.map((title, idx) => (
          <SlideTabPill
            key={title}
            title={title}
            idx={idx}
            active={idx === p.index}
            onSelect={() => p.onSelect(idx)}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={p.onPrev} disabled={p.index === 0}>
          <IconArrowLeft size={14} stroke={1.5} />
          <span>上一页</span>
          <Kbd className="hidden sm:inline-flex">←</Kbd>
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={p.onNext}
          disabled={p.index === SLIDE_TITLES.length - 1}
        >
          <span>下一页</span>
          <Kbd className="hidden sm:inline-flex">→</Kbd>
          <IconArrowRight size={14} stroke={1.5} />
        </Button>
      </div>
    </footer>
  );
}

function buildDeckSlides(data: PresentSlideData) {
  return [
    <SlideConclusion key="conclusion" data={data} />,
    <SlideValuation key="valuation" data={data} />,
    <SlideHypotheses key="hypotheses" data={data} />,
    <SlideRedline key="redline" data={data} />,
    <SlideGuidance key="guidance" data={data} />,
    <SlideExit key="exit" data={data} />,
  ];
}

function useDeckNavigation(exitHref: string) {
  const router = useRouter();
  const [nav, setNav] = useState<{ index: number; dir: 1 | -1 }>({ index: 0, dir: 1 });
  const goTo = useCallback(
    (next: number) =>
      setNav((cur) => {
        const clamped = Math.max(0, Math.min(SLIDE_TITLES.length - 1, next));
        if (clamped === cur.index) return cur;
        syncSlideQuery(clamped);
        return { index: clamped, dir: clamped > cur.index ? 1 : -1 };
      }),
    [],
  );
  useEffect(() => {
    const raw = Number(new URLSearchParams(window.location.search).get("slide"));
    if (Number.isInteger(raw) && raw >= 1 && raw <= SLIDE_TITLES.length) {
      setNav({ index: raw - 1, dir: 1 });
    }
  }, []);
  const goPrev = useCallback(() => goTo(nav.index - 1), [goTo, nav.index]);
  const goNext = useCallback(() => goTo(nav.index + 1), [goTo, nav.index]);
  const onExit = useCallback(() => router.push(exitHref), [exitHref, router]);
  usePresentKeyboard({ count: SLIDE_TITLES.length, goPrev, goNext, goTo, onExit });
  return { nav, goTo, goPrev, goNext };
}

export function ThesisPresentDeck({ data }: { data: PresentSlideData }) {
  const reduced = useReducedMotion();
  const exitHref = `/thesis/${data.thesis.id}`;
  const { nav, goTo, goPrev, goNext } = useDeckNavigation(exitHref);
  const slides = buildDeckSlides(data);

  return (
    <div className="kanon-ambient-canvas flex min-h-dvh flex-col text-ink-primary">
      <PresentHeader ticker={data.thesis.ticker} index={nav.index} exitHref={exitHref} />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 pb-12 pt-[clamp(40px,10vh,96px)]">
        <motion.div
          key={nav.index}
          custom={nav.dir}
          variants={KANON_STEP_VARIANTS}
          initial={reduced ? false : "enter"}
          animate="center"
          className="no-print"
        >
          {slides[nav.index]}
        </motion.div>
        <div className="print-only space-y-10">
          {slides.map((slide, idx) => (
            <div
              key={SLIDE_TITLES[idx]}
              className="print-keep-together border-b border-hairline pb-8"
            >
              {slide}
            </div>
          ))}
        </div>
      </main>
      <PresentFooter index={nav.index} onSelect={goTo} onPrev={goPrev} onNext={goNext} />
    </div>
  );
}
