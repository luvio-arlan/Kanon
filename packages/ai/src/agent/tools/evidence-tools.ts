import { z } from "zod";
import { wrapUntrustedEvidence } from "../../copilot/safe-provider-fetch";
import { hybridSearchChunks } from "../../retrieval/hybrid-search";
import { ftsCitation } from "../autonomous/evidence-packets";
import { searchFilingExcerpts } from "../filing-search-tool";
import {
  buildGuidanceAuditPacket,
  buildPeersPacket,
  formatFinancialsPacket,
} from "../ic-context-packets";
import { defineResearchTool, type ResearchContext } from "./research-tool";

const focusInput = z.object({ focus: z.string().min(1).optional() });

async function searchCorpus(ctx: ResearchContext, query: string) {
  const excerpts = searchFilingExcerpts({
    query,
    filings: ctx.cachedFilings,
    researchNotes: ctx.researchNotes,
    sourceText: ctx.sourceText,
    limit: 4,
  });
  const candidateChunks = ctx.searchFts
    ? await ctx.searchFts(query).catch(() => ctx.ftsChunks ?? [])
    : (ctx.ftsChunks ?? []);
  const fts = hybridSearchChunks({ query, chunks: candidateChunks, topK: 6 });
  return [
    ...fts.map(({ chunk }) => ({ citation: ftsCitation(chunk), text: chunk.text })),
    ...excerpts,
  ];
}

export const EVIDENCE_TOOLS = [
  defineResearchTool({
    name: "search_primary_filings",
    traceName: "agent_search_filings",
    label: "自主检索原文",
    description: "跨语种检索 10-K/10-Q 与多季法说会纪要库，返回带段落坐标的原文证据",
    input: z.object({ query: z.string().min(2) }),
    run: async (ctx, { query }) => {
      const hits = await searchCorpus(ctx, query);
      return {
        label: `自主检索原文「${query.slice(0, 18)}」`,
        finding:
          hits.length > 0
            ? wrapUntrustedEvidence(
                "原文检索命中段落",
                hits.map((h) => `[${h.citation}] ${h.text.slice(0, 500)}`).join("\n"),
              )
            : "未检索到匹配段落。",
        citation: hits[0]?.citation ?? `${ctx.thesis.ticker} 资料库`,
      };
    },
  }),
  defineResearchTool({
    name: "inspect_financial_history",
    traceName: "agent_inspect_financials",
    label: "自主核查 5 年财报与 Form 4",
    description: "调取 5 年完整财报、ROIC/ROIIC、SBC 及 Form 4 内部人交易明细",
    input: focusInput,
    run: (ctx) => ({
      finding: formatFinancialsPacket(ctx.secSnapshot),
      citation: `SEC XBRL & Form 4 · ${ctx.thesis.ticker}`,
    }),
  }),
  defineResearchTool({
    name: "audit_guidance_credibility",
    traceName: "agent_audit_guidance",
    label: "审计管理层指引兑现轨迹",
    description: "比对管理层多季法说会承诺、指引兑现记录与历史季度复盘",
    input: focusInput,
    run: (ctx) => ({
      finding: buildGuidanceAuditPacket(
        ctx.thesis.ticker,
        ctx.researchNotes ?? [],
        ctx.reviews ?? [],
      ),
      citation: `${ctx.thesis.ticker} 多季纪要库`,
    }),
  }),
  defineResearchTool({
    name: "check_peers_and_consensus",
    traceName: "agent_check_peers",
    label: "核对行业同业坐标与外部预期",
    description: "核对行业可比公司估值/ROIC、同业倍数区间及已接入的外部卖方预期",
    input: focusInput,
    run: (ctx) => ({
      finding: buildPeersPacket(ctx.benchmarks),
      citation: `${ctx.thesis.ticker} 行业同业基准`,
    }),
  }),
];
