import { type StarterHypothesisDraft, StarterHypothesisDraftSchema } from "@kanon/core";
import { generateObject } from "ai";
import { z } from "zod";
import { type ByokCredentials, resolveByokModel } from "./run-copilot";

const DRAFT_TIMEOUT_MS = 12_000;
const DraftSchema = z.object({ hypotheses: z.array(StarterHypothesisDraftSchema).length(3) });

const SYSTEM =
  "你是买方研究助理，为一家上市公司起草 3 条可被证伪的核心假设。只写该公司所处行业真正决定盈利的驱动变量，阈值须是可对照财报核验的具体数字或相对区间；严禁编造该公司的具体财务数据，不确定时用相对表述（如「不低于近 3 年中枢」）。简体中文，克制，不写口号。";

export interface StarterDraftResult {
  hypotheses: StarterHypothesisDraft[];
  usage: { promptTokens: number; completionTokens: number };
}

/**
 * Industry-aware starter hypotheses for a brand-new dossier. Best effort: any failure (no key,
 * timeout, schema miss) returns null so creation falls back to the neutral template.
 */
export async function draftStarterHypotheses(params: {
  ticker: string;
  companyName: string;
  sectorTag: string;
  byok?: ByokCredentials;
}): Promise<StarterDraftResult | null> {
  let model: ReturnType<typeof resolveByokModel>;
  try {
    model = resolveByokModel(params.byok);
  } catch {
    return null;
  }
  if (!model) return null;
  try {
    const res = await generateObject({
      model,
      system: SYSTEM,
      schema: DraftSchema,
      maxOutputTokens: 600,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(DRAFT_TIMEOUT_MS),
      prompt: `标的：${params.companyName}（${params.ticker}），赛道：${params.sectorTag}。输出 3 条假设：title 为一句可证伪的断言，metricLabel 为用于核验的指标名，threshold 为通过线。`,
    });
    return {
      hypotheses: res.object.hypotheses,
      usage: {
        promptTokens: res.usage?.inputTokens ?? 0,
        completionTokens: res.usage?.outputTokens ?? 0,
      },
    };
  } catch {
    return null;
  }
}
