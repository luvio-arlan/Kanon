"use client";

import {
  Button,
  buttonVariants,
  KANON_STEP_VARIANTS,
  KANON_TRANSITION_FAST,
  KanonMark,
  Kbd,
} from "@kanon/ui";
import { IconArrowLeft, IconArrowRight, IconPrinter, IconX } from "@tabler/icons-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { syncSlideQuery, usePresentKeyboard } from "./present-keyboard";
import { type PresentSlideData, SlideConclusion, SlideHypotheses } from "./present-slide";
import { SlideExit, SlideGuidance, SlideRedline } from "./present-slide-intel";
import { SlideValuation } from "./present-slide-valuation";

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
    <header className="no-print kanon-topbar-glass sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-hairline px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <KanonMark size={16} accent />
        <span className="font-mono text-xs font-semibold tracking-wider text-ink-primary">
          {p.ticker}
        </span>
        <span
          role="status"
          aria-atomic="true"
          className="whitespace-nowrap font-figure text-xs tabular-nums text-ink-muted"
        >
          {p.index + 1} / {SLIDE_TITLES.length}
          <span className="hidden sm:inline"> · {SLIDE_TITLES[p.index]}</span>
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
          className={buttonVariants({ variant: "outline", size: "sm" })}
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
      <span className="relative z-[1] font-figure tabular-nums">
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

function useDeckNavigation(exitHref: string, slide: number) {
  const router = useRouter();
  const [nav, setNav] = useState<{ index: number; dir: 1 | -1 | 0 }>({
    index: Number.isInteger(slide) && slide >= 1 && slide <= SLIDE_TITLES.length ? slide - 1 : 0,
    dir: 0,
  });
  const goTo = useCallback(
    (next: number) => {
      const index = Math.max(0, Math.min(SLIDE_TITLES.length - 1, next));
      if (index === nav.index) return;
      syncSlideQuery(index);
      setNav({ index, dir: index > nav.index ? 1 : -1 });
    },
    [nav.index],
  );
  const goPrev = useCallback(() => goTo(nav.index - 1), [goTo, nav.index]);
  const goNext = useCallback(() => goTo(nav.index + 1), [goTo, nav.index]);
  const onExit = useCallback(() => router.push(exitHref), [exitHref, router]);
  usePresentKeyboard({ count: SLIDE_TITLES.length, goPrev, goNext, goTo, onExit });
  return { nav, goTo, goPrev, goNext };
}

export function ThesisPresentDeck({ data, slide }: { data: PresentSlideData; slide: number }) {
  const exitHref = `/thesis/${data.thesis.id}`;
  const { nav, goTo, goPrev, goNext } = useDeckNavigation(exitHref, slide);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const slides = buildDeckSlides(data);

  return (
    <div className="kanon-workbench kanon-paper flex min-h-dvh flex-col bg-surface text-ink-primary">
      <PresentHeader ticker={data.thesis.ticker} index={nav.index} exitHref={exitHref} />
      <main
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          const start = touch.current;
          touch.current = null;
          if (!t || !start || !window.getSelection()?.isCollapsed) return;
          const dx = t.clientX - start.x;
          if (Math.abs(dx) > Math.max(64, Math.abs(t.clientY - start.y) * 2))
            (dx < 0 ? goNext : goPrev)();
        }}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 pb-12 pt-[clamp(40px,10vh,96px)]"
      >
        <motion.div
          key={nav.index}
          custom={nav.dir}
          variants={KANON_STEP_VARIANTS}
          initial={nav.dir === 0 ? false : "enter"}
          animate="center"
          className="no-print"
        >
          {slides[nav.index]}
        </motion.div>
        <PrintDeck slides={slides} />
      </main>
      <PresentFooter index={nav.index} onSelect={goTo} onPrev={goPrev} onNext={goNext} />
    </div>
  );
}
function PrintDeck({ slides }: { slides: ReturnType<typeof buildDeckSlides> }) {
  return (
    <div className="print-only space-y-10">
      {slides.map((slide, idx) => (
        <div key={SLIDE_TITLES[idx]} className="print-keep-together border-b border-hairline pb-8">
          {slide}
        </div>
      ))}
    </div>
  );
}
