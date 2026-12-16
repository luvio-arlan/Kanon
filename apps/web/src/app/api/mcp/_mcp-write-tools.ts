import crypto from "node:crypto";
import {
  type ApiTokenScope,
  CreateQuarterlyReviewSchema,
  type CrossCheck,
  CrossCheckSchema,
  type ThesisCatalyst,
  ThesisCatalystSchema,
} from "@kanon/core";
import {
  createQuarterlyReview,
  getThesisByTicker,
  type KanonDb,
  updateThesisStepChecked,
} from "@kanon/core/db";
import { MCP_WRITE_TOOL_DEFINITIONS } from "./_mcp-read-schemas";
import { handleSubmitVersionedProposal } from "./_mcp-v3-tools";

const WRITE_TOOL_NAMES = new Set<string>(MCP_WRITE_TOOL_DEFINITIONS.map((t) => t.name));

export function isMcpWriteTool(name: string): boolean {
  return WRITE_TOOL_NAMES.has(name);
}

async function resolveThesisByTicker(db: KanonDb, userId: string, args: Record<string, unknown>) {
  const ticker = typeof args.ticker === "string" ? args.ticker.trim().toUpperCase() : "";
  if (!ticker) return { error: "Missing required argument: ticker" } as const;
  const match = await getThesisByTicker(db, ticker, userId);
  if (!match) return { error: `未找到标的 ${ticker} 的研究档案。` } as const;
  return { thesis: match } as const;
}

function strArg(args: Record<string, unknown>, key: string, fallback = ""): string {
  return typeof args[key] === "string" ? args[key].trim() : fallback;
}

function formatStepWriteFailure(kind: string, label: string) {
  const error = kind === "conflict" ? "标的已被并发修改，请重试。" : `无权限写入${label}。`;
  return { isError: true, payload: { error, code: kind } };
}

async function runAppendCrossCheck(db: KanonDb, userId: string, args: Record<string, unknown>) {
  const resolved = await resolveThesisByTicker(db, userId, args);
  if ("error" in resolved) return { isError: true, payload: { error: resolved.error } };
  const candidate: CrossCheck = {
    id: `${resolved.thesis.id}-cc-mcp-${crypto.randomUUID().slice(0, 6)}`,
    peerCompany: strArg(args, "peerCompany"),
    peerRole: strArg(args, "peerRole", "primary") as CrossCheck["peerRole"],
    topic: strArg(args, "topic"),
    sourceAnchor: strArg(args, "sourceAnchor"),
    statement: strArg(args, "statement"),
    alignment: strArg(args, "alignment", "pending") as CrossCheck["alignment"],
    takeaway: strArg(args, "takeaway"),
    hypothesisId: typeof args.hypothesisId === "string" ? args.hypothesisId.trim() : null,
  };
  const parsed = CrossCheckSchema.safeParse(candidate);
  if (!parsed.success)
    return { isError: true, payload: { error: parsed.error.issues[0]?.message } };
  const res = await updateThesisStepChecked(
    db,
    resolved.thesis.id,
    { step: "cross_checks", crossChecks: [...resolved.thesis.crossChecks, parsed.data] },
    userId,
    resolved.thesis.updatedAt,
  );
  if (res.kind !== "ok") return formatStepWriteFailure(res.kind, "交叉验证记录");
  return { payload: { ok: true, id: parsed.data.id, ticker: resolved.thesis.ticker } };
}

async function runAddCatalyst(db: KanonDb, userId: string, args: Record<string, unknown>) {
  const resolved = await resolveThesisByTicker(db, userId, args);
  if ("error" in resolved) return { isError: true, payload: { error: resolved.error } };
  const candidate: ThesisCatalyst = {
    id: `${resolved.thesis.id}-cat-mcp-${crypto.randomUUID().slice(0, 6)}`,
    title: strArg(args, "title"),
    dateLabel: strArg(args, "dateLabel"),
    category: strArg(args, "category", "earnings") as ThesisCatalyst["category"],
    impact: strArg(args, "impact", "medium") as ThesisCatalyst["impact"],
    direction: strArg(args, "direction", "bullish") as ThesisCatalyst["direction"],
    status: "upcoming",
    verificationMetric: strArg(args, "verificationMetric"),
    note: strArg(args, "note"),
  };
  const parsed = ThesisCatalystSchema.safeParse(candidate);
  if (!parsed.success)
    return { isError: true, payload: { error: parsed.error.issues[0]?.message } };
  const res = await updateThesisStepChecked(
    db,
    resolved.thesis.id,
    { step: "catalysts", catalysts: [...resolved.thesis.catalysts, parsed.data] },
    userId,
    resolved.thesis.updatedAt,
  );
  if (res.kind !== "ok") return formatStepWriteFailure(res.kind, "催化剂里程碑");
  return { payload: { ok: true, id: parsed.data.id, ticker: resolved.thesis.ticker } };
}

async function runDraftReview(db: KanonDb, userId: string, args: Record<string, unknown>) {
  const resolved = await resolveThesisByTicker(db, userId, args);
  if ("error" in resolved) return { isError: true, payload: { error: resolved.error } };
  const parsed = CreateQuarterlyReviewSchema.safeParse({
    quarterLabel: args.quarterLabel,
    summary: args.summary,
    hypothesisVerdicts: args.hypothesisVerdicts,
    applyStatusUpdates: args.applyStatusUpdates === undefined ? false : args.applyStatusUpdates,
  });
  if (!parsed.success)
    return { isError: true, payload: { error: parsed.error.issues[0]?.message } };
  const created = await createQuarterlyReview(db, resolved.thesis.id, parsed.data, userId);
  if (!created) return { isError: true, payload: { error: "写入季度复盘失败。" } };
  return {
    payload: {
      ok: true,
      reviewId: created.review.id,
      ticker: resolved.thesis.ticker,
      appliedStatusUpdates: parsed.data.applyStatusUpdates,
    },
  };
}

export async function executeMcpWriteToolCall(
  db: KanonDb,
  userId: string,
  name: string,
  args: Record<string, unknown>,
  scope: ApiTokenScope,
): Promise<{ isError?: boolean; payload: unknown }> {
  if (scope !== "read_write") {
    return {
      isError: true,
      payload: { error: "Forbidden: write tools require a read_write PAT scope." },
    };
  }
  if (name === "append_cross_check_note") return runAppendCrossCheck(db, userId, args);
  if (name === "submit_versioned_proposal") return handleSubmitVersionedProposal(db, userId, args);
  if (name === "add_catalyst_event") return runAddCatalyst(db, userId, args);
  if (name === "draft_quarterly_review") return runDraftReview(db, userId, args);
  return { isError: true, payload: { error: `Unknown MCP write tool: ${name}` } };
}
