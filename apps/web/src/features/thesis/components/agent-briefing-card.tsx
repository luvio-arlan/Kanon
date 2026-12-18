"use client";

import type { AgentBriefing, AgentPartialSynthesis } from "@kanon/core";
import { formatPct } from "@kanon/core";
import {
  AgentThinking,
  cn,
  formatMoney,
  KANON_ROW_ITEM,
  KANON_ROW_STAGGER,
  KANON_TRANSITION_FAST,
  ReadinessRing,
} from "@kanon/ui";
import { motion, useReducedMotion } from "framer-motion";

type DebateTone = "pass" | "warn" | "coral" | "muted";

const DOT_TONE: Record<DebateTone, string> = {
  pass: "bg-status-pass",
  warn: "bg-status-warn",
  coral: "bg-accent-coral",
  muted: "bg-ink-muted",
};

function DebateDossierRow({
  roleLabel,
  tone,
  body,
  animated = false,
}: {
  roleLabel: string;
  tone: DebateTone;
  body: string;
  animated?: boolean;
}) {
  const reduce = useReducedMotion() ?? false;
  if (animated && !reduce) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={KANON_TRANSITION_FAST}
        className="px-5 py-4 sm:px-6"
      >
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-pill", DOT_TONE[tone])} />
          <span className="text-xs font-semibold tracking-[0.02em] text-ink-primary">
            {roleLabel}
          </span>
        </div>
        <p className="mt-2 text-sm leading-[1.75] text-ink-secondary">{body}</p>
      </motion.div>
    );
  }
  return (
    <motion.div variants={KANON_ROW_ITEM} className="px-5 py-4 sm:px-6">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-pill", DOT_TONE[tone])} />
        <span className="text-xs font-semibold tracking-[0.02em] text-ink-primary">
          {roleLabel}
        </span>
      </div>
      <p className="mt-2 text-sm leading-[1.75] text-ink-secondary">{body}</p>
    </motion.div>
  );
}

const STALE_PRICE_DRIFT = 0.1;

function PriceBasisLine({
  basis,
  livePrice,
  currency = "USD",
}: {
  basis: number;
  livePrice?: number;
  currency?: string;
}) {
  const drift = livePrice && livePrice > 0 ? (livePrice - basis) / basis : 0;
  const stale = Math.abs(drift) >= STALE_PRICE_DRIFT;
  return (
    <div
      className={cn(
        "mt-3 border-t border-hairline pt-3 font-mono text-xs tabular-nums",
        stale ? "text-status-warn" : "text-ink-muted",
      )}
    >
      审计时价格 {formatMoney(basis, currency)}
      {stale && livePrice
        ? ` · 现价 ${formatMoney(livePrice, currency)}（${formatPct(drift * 100, 1, { signed: true })}），结论中的赔率与买点可能已过时，建议重新审计。`
        : null}
    </div>
  );
}

function VerdictMonolith({
  briefing,
  livePrice,
  currency,
}: {
  briefing: AgentBriefing;
  livePrice?: number;
  currency?: string;
}) {
  return (
    <motion.section
      variants={KANON_ROW_ITEM}
      className="kanon-surface-specular rounded-panel border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs font-medium text-ink-muted">投委会裁决</span>
        <div className="inline-flex items-center gap-2.5">
          <span className="text-xs text-ink-muted">材料完整度</span>
          <span className="font-mono text-2xl font-light tracking-[-0.04em] text-ink-primary tabular-nums">
            {briefing.convictionScore}
            <span className="ml-0.5 text-xs font-normal text-ink-muted">%</span>
          </span>
          <ReadinessRing scorePct={briefing.convictionScore} size={28} strokeWidth={2.2} />
        </div>
      </div>
      <p className="mt-3 text-[16px] font-semibold leading-[1.6] tracking-[-0.015em] text-ink-primary">
        {briefing.verdict}
      </p>
      {briefing.priceBasis ? (
        <PriceBasisLine basis={briefing.priceBasis} livePrice={livePrice} currency={currency} />
      ) : null}
      {briefing.fallbackReason ? (
        <div className="mt-3 border-t border-hairline pt-3 text-xs text-status-warn">
          {briefing.fallbackReason}
        </div>
      ) : null}
    </motion.section>
  );
}

export function AgentBriefingCard({
  briefing,
  livePrice,
  currency,
}: {
  briefing: AgentBriefing;
  livePrice?: number;
  currency?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      variants={KANON_ROW_STAGGER}
      initial={reduce ? false : "hidden"}
      animate="visible"
      className="space-y-4"
    >
      <VerdictMonolith briefing={briefing} livePrice={livePrice} currency={currency} />
      <motion.section
        variants={KANON_ROW_STAGGER}
        className="kanon-surface-specular divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface"
      >
        <DebateDossierRow roleLabel="基本面多头" tone="pass" body={briefing.bullSynthesis} />
        <DebateDossierRow roleLabel="法证空头" tone="warn" body={briefing.bearCritique} />
        {briefing.bearRebuttal ? (
          <DebateDossierRow roleLabel="反向质询" tone="coral" body={briefing.bearRebuttal} />
        ) : null}
        <DebateDossierRow roleLabel="财务法证" tone="muted" body={briefing.accountingCheck} />
      </motion.section>
    </motion.div>
  );
}

export function AgentStreamingCard({ partial }: { partial: AgentPartialSynthesis }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={KANON_TRANSITION_FAST}
      className="divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface"
    >
      <div className="px-5 py-3.5 sm:px-6">
        <AgentThinking variant="wave" label="投委会辩论推演中" />
      </div>
      {partial.verdict ? (
        <div className="px-5 py-4 text-[15px] font-semibold leading-snug text-ink-primary sm:px-6">
          {partial.verdict}
        </div>
      ) : null}
      {partial.bullSynthesis ? (
        <DebateDossierRow
          roleLabel="基本面多头"
          tone="pass"
          body={partial.bullSynthesis}
          animated
        />
      ) : null}
      {partial.bearCritique ? (
        <DebateDossierRow roleLabel="法证空头" tone="warn" body={partial.bearCritique} animated />
      ) : null}
      {partial.bearRebuttal ? (
        <DebateDossierRow roleLabel="反向质询" tone="coral" body={partial.bearRebuttal} animated />
      ) : null}
      {partial.accountingCheck ? (
        <DebateDossierRow
          roleLabel="财务法证"
          tone="muted"
          body={partial.accountingCheck}
          animated
        />
      ) : null}
    </motion.div>
  );
}
