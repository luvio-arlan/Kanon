import crypto from "node:crypto";
import { ECB_FX_CURRENCIES } from "@kanon/ai";
import {
  FLEX_REPORT_UNREADABLE_MESSAGE,
  FlexReportError,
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
import { jsonError, jsonOk, jsonValidationError, readJsonBody } from "../../_lib/http";
import { createTtlCache } from "../../_lib/reliability/ttl-cache";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";
import { ensureFxCoverage } from "../fx-coverage";

export const dynamic = "force-dynamic";

type Input = ReturnType<typeof IbkrImportRequestSchema.parse>;
type ParsedFlex = ReturnType<typeof parseIbkrFlexReport>;
type PreparedFlex = { parsed: ParsedFlex; fxCovered: boolean };
const preparedReports = createTtlCache<PreparedFlex>({ ttlMs: 15 * 60_000, maxEntries: 32 });

function preparedReportKey(userId: string, data: Exclude<Input, { op: "reverse_batch" }>) {
  const digest = crypto.createHash("sha256").update(data.payload).digest("hex");
  return `${userId}:${data.format}:${digest}`;
}

function parseFlexForImport(data: Exclude<Input, { op: "reverse_batch" }>): ParsedFlex {
  try {
    return parseIbkrFlexReport(data.payload, data.format);
  } catch (err) {
    throw new LedgerPolicyError(
      "INVALID_FLEX_REPORT",
      err instanceof FlexReportError ? err.message : FLEX_REPORT_UNREADABLE_MESSAGE,
    );
  }
}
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
  const key = preparedReportKey(userId, data);
  const cached = preparedReports.get(key);
  const parsed = cached?.parsed ?? parseFlexForImport(data);
  let fxCovered = cached?.fxCovered ?? false;
  const first = parsed.trades.map((t) => t.tradeDate).sort()[0];
  if (first && !fxCovered) {
    const outcome = await ensureFxCoverage(ECB_FX_CURRENCIES, first, "/api/portfolio/import-ibkr");
    fxCovered = outcome !== "failed";
  }
  preparedReports.set(key, { parsed, fxCovered });
  return parsed;
}
export async function POST(request: Request) {
  const startedAt = performance.now();
  const csrf = verifySameOrigin(request, startedAt);
  if (csrf) return csrf;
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
  if (!parsed.success) return jsonValidationError(parsed.error, "导入请求无效", startedAt);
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
