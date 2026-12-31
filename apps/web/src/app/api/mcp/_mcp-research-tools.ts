import { RESEARCH_TOOL_CATALOG } from "@kanon/ai";
import {
  hasLocalOnlyMarker,
  priceResearchThesis,
  restrictedFinancials,
  TickerSymbolSchema,
} from "@kanon/core";
import { getThesisByTicker, type KanonDb } from "@kanon/core/db";
import { z } from "zod";
import { loadAgentEvidence } from "../_lib/research/agent-evidence";
import { LOCAL_FINANCIAL_MESSAGE } from "./_mcp-evidence";

const PREFIX = "ic_";

const READ_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const tickerArg = z.object({ ticker: TickerSymbolSchema });

export const MCP_RESEARCH_TOOL_DEFINITIONS = RESEARCH_TOOL_CATALOG.map((spec) => ({
  name: `${PREFIX}${spec.name}`,
  description: `${spec.label}。${spec.description}`,
  inputSchema: z.toJSONSchema(tickerArg.extend(spec.input.shape), { io: "input" }),
  annotations: READ_ANNOTATIONS,
}));

export function isMcpResearchTool(name: string): boolean {
  return (
    name.startsWith(PREFIX) && RESEARCH_TOOL_CATALOG.some((t) => `${PREFIX}${t.name}` === name)
  );
}

export async function executeMcpResearchTool(params: {
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>;
  userId: string;
  name: string;
  args: Record<string, unknown>;
}): Promise<{ isError?: boolean; payload: unknown }> {
  const spec = RESEARCH_TOOL_CATALOG.find((t) => `${PREFIX}${t.name}` === params.name);
  const ticker = tickerArg.safeParse(params.args);
  if (!spec || !ticker.success) {
    return { isError: true, payload: { error: "Invalid arguments: ticker is required" } };
  }
  const input = spec.input.safeParse(params.args);
  if (!input.success) {
    return { isError: true, payload: { error: z.prettifyError(input.error) } };
  }
  const thesis = await params.withDb((tx) =>
    getThesisByTicker(tx, ticker.data.ticker, params.userId),
  );
  if (!thesis) {
    return { isError: true, payload: { error: `未找到标的 ${ticker.data.ticker} 的研究档案。` } };
  }
  const evidence = await loadAgentEvidence({
    withDb: params.withDb,
    thesis,
    userId: params.userId,
  });
  if (restrictedFinancials(evidence.secSnapshot))
    return { isError: true, payload: { error: LOCAL_FINANCIAL_MESSAGE } };
  const priced = priceResearchThesis(thesis, evidence.marketQuote);
  const result = await spec.execute({ thesis: priced.thesis, ...evidence }, input.data);
  if (hasLocalOnlyMarker(result))
    return { isError: true, payload: { error: "此资料仅限本地使用。" } };
  return {
    payload: {
      tool: spec.name,
      priceEvidence: priced.priceEvidence,
      ticker: thesis.ticker,
      factual: result.factual ?? true,
      finding: result.finding,
      citation: result.citation,
      proposal: result.proposal ?? null,
    },
  };
}
