import { ECB_FX_CURRENCIES } from "@kanon/ai";
import {
  IbkrImportCommitResponseSchema,
  IbkrImportPreviewResponseSchema,
  IbkrImportRequestSchema,
  IbkrReverseBatchResponseSchema,
  parseIbkrFlexReport,
} from "@kanon/core";
import {
  commitIbkrFlexImport,
  type KanonDb,
  LedgerPolicyError,
  listPortfolioAccounts,
  previewIbkrFlexImport,
  reverseIbkrImportBatch,
} from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, readJsonBody } from "../../_lib/http";
import {
  checkPersistentRateLimit,
  checkPrincipalRateLimit,
  verifySameOrigin,
} from "../../_lib/request-guards";
import { ensureFxCoverage } from "../fx-coverage";

export const dynamic = "force-dynamic";

type Input = ReturnType<typeof IbkrImportRequestSchema.parse>;
type ParsedFlex = ReturnType<typeof parseIbkrFlexReport>;
async function dispatch(tx: KanonDb, userId: string, data: Input, parsedReport?: ParsedFlex) {
  switch (data.op) {
    case "commit":
      return IbkrImportCommitResponseSchema.parse(
        await commitIbkrFlexImport(tx, { ...data, userId, parsedReport }),
      );
    case "preview":
      return IbkrImportPreviewResponseSchema.parse(
        await previewIbkrFlexImport(tx, { ...data, userId, parsedReport }),
      );
    case "reverse_batch":
      return IbkrReverseBatchResponseSchema.parse(
        await reverseIbkrImportBatch(tx, { ...data, userId }),
      );
  }
}
async function prepare(
  data: Exclude<Input, { op: "reverse_batch" }>,
  userId: string,
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
): Promise<ParsedFlex> {
  const accounts = await withDb((tx) => listPortfolioAccounts(tx, userId));
  if (!accounts.some((a) => a.id === data.accountId)) {
    throw new LedgerPolicyError("ACCOUNT_NOT_FOUND", "投资组合账户不存在。", 404);
  }
  let parsed: ParsedFlex;
  try {
    parsed = parseIbkrFlexReport(data.payload, data.format);
  } catch (err) {
    throw new LedgerPolicyError(
      "INVALID_FLEX_REPORT",
      err instanceof Error ? err.message : "Invalid report",
    );
  }
  const first = parsed.trades.map((t) => t.tradeDate).sort()[0];
  if (first) await ensureFxCoverage(ECB_FX_CURRENCIES, first, "/api/portfolio/import-ibkr");
  return parsed;
}
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrf = verifySameOrigin(request, startedAt);
  if (csrf) return csrf;
  const rate = await checkPersistentRateLimit(
    request,
    { bucket: "ibkr_import", maxRequests: 20, windowMs: 60000 },
    startedAt,
  );
  if (rate) return rate;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const principalErr = await checkPrincipalRateLimit(
    auth.user.id,
    { bucket: "ibkr_import", maxRequests: 20, windowMs: 60000 },
    startedAt,
  );
  if (principalErr) return principalErr;
  const body = await readJsonBody(request, startedAt, 2_500_000);
  if (!body.ok) return body.response;
  const parsed = IbkrImportRequestSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("Invalid import request", 400, startedAt, "INVALID_INPUT");
  try {
    const parsedReport =
      parsed.data.op !== "reverse_batch"
        ? await prepare(parsed.data, auth.user.id, auth.withDb)
        : undefined;
    const result = await auth.withDb((tx) => dispatch(tx, auth.user.id, parsed.data, parsedReport));
    return jsonOk(result, startedAt, parsed.data.op === "commit" ? 201 : 200);
  } catch (err) {
    if (err instanceof LedgerPolicyError)
      return jsonError(err.message, err.status, startedAt, err.code);
    throw err;
  }
}
