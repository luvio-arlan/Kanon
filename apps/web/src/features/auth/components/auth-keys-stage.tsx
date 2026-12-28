"use client";

import {
  KANON_EDITORIAL_FADE,
  KANON_MASK_RISE,
  KANON_STAGGER_CONTAINER,
  KanonMark,
  Tooltip,
} from "@kanon/ui";
import { motion } from "framer-motion";
import Image from "next/image";

const OFFICIAL_SITE_URL = "https://kanon.hk";
const HEADLINE = ["研究，", "有自己的节奏。"];

export function AuthKeysStage() {
  return (
    <aside data-theme="light" className="relative hidden overflow-hidden lg:col-span-6 lg:block">
      <Image
        src="/images/keys.webp"
        alt=""
        fill
        priority
        sizes="50vw"
        className="object-cover object-bottom"
      />
      <div className="relative z-10 space-y-10 p-12 xl:p-16">
        <Tooltip content="返回 KANON 官网">
          <a
            href={OFFICIAL_SITE_URL}
            aria-label="返回 KANON 官网"
            className="inline-flex items-center gap-3 text-ink-primary transition-opacity hover:opacity-75"
          >
            <KanonMark size={24} accent />
            <span className="font-semibold tracking-[0.08em]">KANON</span>
          </a>
        </Tooltip>
        <motion.div
          variants={KANON_STAGGER_CONTAINER}
          initial="hidden"
          animate="visible"
          className="space-y-5 text-ink-primary"
        >
          <h2 className="text-5xl font-extrabold leading-[1.16] xl:text-6xl">
            {HEADLINE.map((line) => (
              <span key={line} className="block overflow-hidden">
                <motion.span variants={KANON_MASK_RISE} className="block">
                  {line}
                </motion.span>
              </span>
            ))}
          </h2>
          <motion.p variants={KANON_EDITORIAL_FADE} className="text-lg">
            数字有出处，判断由你来定。
          </motion.p>
        </motion.div>
      </div>
    </aside>
  );
}
