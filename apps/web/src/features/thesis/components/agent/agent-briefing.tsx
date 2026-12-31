"use client";

import type { AgentBriefing, AgentPartialSynthesis } from "@kanon/core";
import {
  AgentThinking,
  cn,
  KANON_ROW_ITEM,
  KANON_ROW_STAGGER,
  KANON_TRANSITION_FAST,
  ReadinessRing,
} from "@kanon/ui";
import { motion, useReducedMotion } from "framer-motion";
import { AgentPrice, ArchivedPrice } from "./evidence/agent-price";

import { AuditEvidence } from "./evidence/audit-evidence";
import { GroundedText, GroundingNotice } from "./evidence/grounded-text";

type DebateTone = "pass" | "warn" | "ink" | "muted";

const DOT_TONE: Record<DebateTone, string> = {
  pass: "bg-status-pass",
  warn: "bg-status-warn",
  ink: "bg-ink-primary",
  muted: "bg-ink-muted",
};

function DebateDossierRow({
  roleLabel,
  tone,
  body,
  animated = false,
  briefing,
}: {
  roleLabel: string;
  tone: DebateTone;
  body: string;
  animated?: boolean;
  briefing?: AgentBriefing;
}) {
  const reduce = useReducedMotion() ?? false;
  const enter =
    animated && !reduce
      ? {
          initial: { opacity: 0, y: 6 },
          animate: { opacity: 1, y: 0 },
          transition: KANON_TRANSITION_FAST,
        }
      : { variants: KANON_ROW_ITEM };
  return (
    <motion.div {...enter} className="py-3.5 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-pill", DOT_TONE[tone])} />
        <span className="text-xs font-semibold tracking-[0.02em] text-ink-primary">
          {roleLabel}
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
        <GroundedText text={body} report={briefing?.groundingReport} traces={briefing?.traces} />
      </p>
    </motion.div>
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
    <motion.section variants={KANON_ROW_ITEM}>
      <p className="text-reading font-semibold leading-relaxed tracking-[-0.01em] text-ink-primary">
        <GroundedText
          text={briefing.verdict}
          report={briefing.groundingReport}
          traces={briefing.traces}
        />
      </p>
      <p className="mt-2 inline-flex items-center gap-2 font-figure text-xs text-ink-muted tabular-nums">
        <ReadinessRing scorePct={briefing.convictionScore} size={14} />
        材料完整度 {briefing.convictionScore}% ·{" "}
        {briefing.engine === "grounded-local" ? "本地审计" : "模型审计"}
        {briefing.localOnly ? " · 限本地使用" : null}
      </p>
      {briefing.priceEvidence ? (
        <AgentPrice origin="审计" evidence={briefing.priceEvidence} livePrice={livePrice} />
      ) : briefing.priceBasis ? (
        <ArchivedPrice basis={briefing.priceBasis} livePrice={livePrice} currency={currency} />
      ) : null}
      <div className="mt-2">
        <GroundingNotice report={briefing.groundingReport} showSentences />
      </div>
      {briefing.fallbackReason ? (
        <div className="mt-2 text-xs text-status-warn">{briefing.fallbackReason}</div>
      ) : null}
    </motion.section>
  );
}

const ROLES = [
  ["bullSynthesis", "基本面多头", "pass"],
  ["bearCritique", "法证空头", "warn"],
  ["bearRebuttal", "反向质询", "ink"],
  ["accountingCheck", "财务法证", "muted"],
] as const;

function DebateRows({
  briefing,
  report,
}: {
  briefing?: AgentBriefing;
  report: AgentPartialSynthesis;
}) {
  return ROLES.map(([field, label, tone]) => {
    const body = report[field];
    return body ? (
      <DebateDossierRow
        key={field}
        roleLabel={label}
        tone={tone}
        body={body}
        briefing={briefing}
        animated={!briefing}
      />
    ) : null;
  });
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
      <AuditEvidence traces={briefing.traces} />
      <motion.section
        variants={KANON_ROW_STAGGER}
        className="divide-y divide-hairline border-y border-hairline"
      >
        <DebateRows briefing={briefing} report={briefing} />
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
      className="divide-y divide-hairline border-y border-hairline"
    >
      <div className="py-3">
        <AgentThinking variant="wave" label="审计草稿 · 数字待核验" />
      </div>
      {partial.verdict ? (
        <div className="py-3.5 text-reading font-semibold leading-snug text-ink-primary">
          {partial.verdict}
        </div>
      ) : null}
      <DebateRows report={partial} />
    </motion.div>
  );
}
