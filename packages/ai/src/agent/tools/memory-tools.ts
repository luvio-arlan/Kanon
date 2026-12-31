import type { SavedAgentRun } from "@kanon/core";
import { hasLocalOnlyMarker, tickerPricePrefix } from "@kanon/core";
import { z } from "zod";
import { defineResearchTool, type ResearchContext, type ResearchToolResult } from "./research-tool";

const VERDICT_PREVIEW_LENGTH = 120;
const PENDING_TITLES_SHOWN = 3;

function priceDriftLine(run: SavedAgentRun, ticker: string, currentPrice: number): string {
  const cur = tickerPricePrefix(ticker);
  const basis = run.briefing.priceBasis;
  if (!basis) return "";
  const pct = ((currentPrice - basis) / basis) * 100;
  return `价格 ${cur}${basis.toFixed(2)} → ${cur}${currentPrice.toFixed(2)}（${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%）。`;
}

function proposalLine(run: SavedAgentRun): string {
  const { proposals } = run.briefing;
  if (proposals.length === 0) return "上次无修订提案。";
  const applied = new Set(run.appliedProposalIds);
  const pending = proposals.filter((p) => !applied.has(p.id));
  const head = `上次提案 ${proposals.length} 条，已采纳 ${proposals.length - pending.length} 条`;
  if (pending.length === 0) return `${head}。`;
  const titles = pending.slice(0, PENDING_TITLES_SHOWN).map((p) => `「${p.title}」`);
  return `${head}，未采纳 ${titles.join("、")}；除非有新证据，不再重复提出。`;
}

export function priorReviewFinding(ctx: ResearchContext): ResearchToolResult {
  const run = ctx.priorRun;
  if (run?.briefing.localOnly || hasLocalOnlyMarker(run?.briefing))
    return {
      finding: "上次审计包含仅限本地使用的材料，已略过其结论与提案。",
      citation: "KANON 审阅记录",
      factual: true,
    };
  if (!run) {
    return {
      finding: `${ctx.thesis.ticker} 尚无已保存的投委会审阅，本次为首次审阅。`,
      citation: "KANON 审阅记录",
      factual: true,
    };
  }
  const date = run.createdAt.slice(0, 10);
  const verdict = run.briefing.verdict.slice(0, VERDICT_PREVIEW_LENGTH);
  const revisionsSince = (ctx.revisions ?? []).filter((r) => r.createdAt > run.createdAt).length;
  return {
    finding: `上次审阅（${date}）结论：${verdict}${proposalLine(run)}此后档案修订 ${revisionsSince} 次。${priceDriftLine(run, ctx.thesis.ticker, ctx.thesis.currentPrice)}`,
    citation: `KANON 审阅记录 · ${date}`,
    factual: true,
  };
}

export const MEMORY_TOOLS = [
  defineResearchTool({
    pipeline: true,
    input: z.object({}),
    name: "recall_prior_review",
    label: "对照上次审阅：结论、提案采纳情况与此后变化",
    description:
      "Recall the previous saved IC review for this dossier: verdict, which proposals were adopted or left pending, revisions and price drift since.",
    run: priorReviewFinding,
  }),
];
