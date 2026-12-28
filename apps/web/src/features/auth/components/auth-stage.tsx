"use client";

import {
  KANON_EDITORIAL_FADE,
  KANON_MASK_RISE,
  KANON_STAGGER_CONTAINER,
  KanonMark,
  Tooltip,
} from "@kanon/ui";
import { motion } from "framer-motion";
import { useRef } from "react";
import { useBeadStage } from "../lib/use-bead-stage";

const OFFICIAL_SITE_URL = "https://kanon.hk";
const HEADLINE = ["研究，", "有自己的节奏。"];

function HomeLink() {
  return (
    <Tooltip content="返回 KANON 官网">
      <a
        href={OFFICIAL_SITE_URL}
        aria-label="返回 KANON 官网"
        className="inline-flex items-center gap-3 self-start text-ink-primary transition-opacity duration-150 hover:opacity-75"
      >
        <KanonMark size={24} accent />
        <span className="font-semibold tracking-[0.08em]">KANON</span>
      </a>
    </Tooltip>
  );
}

function Headline() {
  return (
    <motion.div
      data-stage-quiet
      variants={KANON_STAGGER_CONTAINER}
      initial="hidden"
      animate="visible"
      className="pointer-events-none space-y-2 self-start text-ink-primary lg:space-y-4"
    >
      <h2 className="text-2xl font-extrabold leading-[1.2] lg:text-5xl xl:text-6xl xl:leading-[1.16] [@media(max-height:760px)]:lg:text-5xl">
        {HEADLINE.map((line) => (
          <span key={line} className="block overflow-hidden">
            <motion.span variants={KANON_MASK_RISE} className="block">
              {line}
            </motion.span>
          </span>
        ))}
      </h2>
      <motion.p
        variants={KANON_EDITORIAL_FADE}
        className="text-sm text-ink-secondary lg:text-lg lg:text-ink-primary"
      >
        数字有出处，判断由你来定。
      </motion.p>
    </motion.div>
  );
}

export function AuthStage({ voice, scene }: { voice: number | null; scene: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const { failed } = useBeadStage({ canvasRef, anchorRef, voice, scene });
  return (
    <aside className="relative flex h-60 flex-col justify-between px-6 pt-5 pb-12 sm:px-12 lg:sticky lg:top-0 lg:h-dvh lg:p-10 xl:p-14 [@media(max-height:760px)]:lg:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 lg:fixed lg:h-dvh lg:w-dvw"
      >
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
      <HomeLink />
      <div
        ref={anchorRef}
        aria-hidden="true"
        className="absolute top-14 right-5 bottom-14 w-36 sm:right-16 lg:static lg:my-8 lg:min-h-0 lg:w-full lg:flex-1"
      >
        {failed ? <KanonMark accent className="mx-auto h-full w-auto" /> : null}
      </div>
      <Headline />
    </aside>
  );
}
