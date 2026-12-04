import {
  IbkrImportCommitResponseSchema,
  IbkrImportPreviewResponseSchema,
  type IbkrImportRequestSchema,
  IbkrReverseBatchResponseSchema,
  LedgerAccountListResponseSchema,
  type RebalancePreviewRequestSchema,
  RebalancePreviewResponseSchema,
} from "@kanon/core";
import { toast } from "sonner";
import type { z } from "zod";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

export type LedgerAccountSummary = z.infer<
  typeof LedgerAccountListResponseSchema
>["accounts"][number];
export type RebalancePreviewRequest = z.input<typeof RebalancePreviewRequestSchema>;
export type RebalancePreviewData = z.infer<typeof RebalancePreviewResponseSchema>;

type IbkrRequest = z.input<typeof IbkrImportRequestSchema>;
export type IbkrPreviewPayload = Omit<Extract<IbkrRequest, { op: "preview" }>, "op">;
export type IbkrCommitPayload = Omit<Extract<IbkrRequest, { op: "commit" }>, "op">;
export type IbkrReverseBatchPayload = Omit<Extract<IbkrRequest, { op: "reverse_batch" }>, "op">;

export type IbkrPreviewData = z.infer<typeof IbkrImportPreviewResponseSchema>;
export type IbkrCommitData = z.infer<typeof IbkrImportCommitResponseSchema>;
export type IbkrReverseBatchData = z.infer<typeof IbkrReverseBatchResponseSchema>;

export async function apiListPortfolioAccounts(
  signal?: AbortSignal,
): Promise<LedgerAccountSummary[] | null> {
  const res = await kanonFetch("/api/portfolio/ledger", LedgerAccountListResponseSchema, {
    fallbackError: "加载组合账本账户失败",
    signal,
  });
  if (!res.ok) {
    if (res.code !== "ABORTED") toast.error(res.error);
    return null;
  }
  return res.data.accounts;
}

export async function apiPreviewRebalance(
  payload: RebalancePreviewRequest,
): Promise<RebalancePreviewData | null> {
  const res = await kanonFetch("/api/portfolio/rebalance", RebalancePreviewResponseSchema, {
    method: "POST",
    body: payload,
    fallbackError: "调仓预演计算失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  return res.data;
}

export async function apiPreviewIbkrImport(
  payload: IbkrPreviewPayload,
): Promise<IbkrPreviewData | null> {
  const res = await kanonFetch("/api/portfolio/import-ibkr", IbkrImportPreviewResponseSchema, {
    method: "POST",
    body: { ...payload, op: "preview" },
    fallbackError: "IBKR 干跑对账失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  return res.data;
}

export async function apiCommitIbkrImport(
  payload: IbkrCommitPayload,
): Promise<IbkrCommitData | null> {
  const res = await kanonFetch("/api/portfolio/import-ibkr", IbkrImportCommitResponseSchema, {
    method: "POST",
    body: { ...payload, op: "commit" },
    fallbackError: "IBKR 批量导入失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  toast.success(`已导入 ${res.data.inserted} 笔成交（批次 ${res.data.importBatchId}）`);
  return res.data;
}

export async function apiReverseIbkrBatch(
  payload: IbkrReverseBatchPayload,
): Promise<IbkrReverseBatchData | null> {
  const res = await kanonFetch("/api/portfolio/import-ibkr", IbkrReverseBatchResponseSchema, {
    method: "POST",
    body: { ...payload, op: "reverse_batch" },
    fallbackError: "批次冲销失败",
  });
  if (!res.ok) {
    toast.error(res.error);
    return null;
  }
  toast.success(`已整批冲销 ${res.data.reversed} 笔成交`);
  return res.data;
}
