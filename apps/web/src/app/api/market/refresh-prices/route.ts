import {
  calibrationChoice,
  type MarketQuoteSnapshot,
  matchesPriceChoice,
  PRICE_CHOICE_LABEL,
  type RefreshPricesRequest,
  RefreshPricesRequestSchema,
  RefreshPricesResponseSchema,
  resolveQuoteTimes,
  type ThesisDetail,
} from "@kanon/core";
import { batchUpdatePriceAnchors, listTheses } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonOk, readValidatedBody } from "../../_lib/http";
import { parseMarketHeaders } from "../../_lib/market-headers";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";
import { resolveLiveQuotes } from "../_live-quotes";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const REFRESH_RATE_POLICY = { bucket: "market_refresh", maxRequests: 20, windowMs: 60 * 1000 };

function eligible(theses: ThesisDetail[], request: RefreshPricesRequest) {
  const byId = new Map(theses.map((row) => [row.id, row]));
  return request.selection.flatMap((choice) => {
    const row = byId.get(choice.thesisId);
    if (
      !row?.ownedByViewer ||
      row.status !== "active" ||
      row.ticker !== choice.ticker ||
      row.updatedAt !== choice.expectedUpdatedAt
    )
      return [];
    return [{ row, choice }];
  });
}

function confirmedEdits(
  candidates: ReturnType<typeof eligible>,
  quotes: Record<string, MarketQuoteSnapshot>,
  mode: RefreshPricesRequest["mode"],
) {
  return candidates.flatMap(({ row, choice }) => {
    const quote = quotes[row.ticker];
    if (!quote || !matchesPriceChoice(choice, calibrationChoice(row, quote, mode))) return [];
    const { quoteAsOf, retrievedAt } = resolveQuoteTimes(quote);
    const stamp = quoteAsOf ? `报价 ${quoteAsOf}` : `抓取 ${retrievedAt ?? "—"}`;
    return [
      {
        thesisId: row.id,
        currentPrice: choice.price,
        label: `${PRICE_CHOICE_LABEL[choice.basis]} · ${choice.source} · ${stamp} · `,
        expectedUpdatedAt: row.updatedAt,
      },
    ];
  });
}

function buildRefreshNotice(count: number, skipped: string[]) {
  if (!skipped.length) return `已校准 ${count} 份档案的参考价`;
  const names = skipped.slice(0, 3).join("、");
  const noun = skipped.length > 3 ? `${names} 等 ${skipped.length} 份档案` : names;
  return `已校准 ${count} 份。${noun} 未通过行情或档案复核，已保留原值。`;
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, REFRESH_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const parsed = await readValidatedBody(
    request,
    startedAt,
    RefreshPricesRequestSchema,
    "请先核对要校准的参考价",
  );
  if (!parsed.ok) return parsed.response;
  const { mode, selection } = parsed.data;
  const all = await auth.withDb((tx) => listTheses(tx, auth.user.id));
  const candidates = eligible(all, parsed.data);
  const { quotes } = await resolveLiveQuotes({
    withDb: auth.withDb,
    tickers: candidates.map(({ row }) => row.ticker),
    creds: parseMarketHeaders(request),
    bypassCache: true,
  });
  const edits = confirmedEdits(candidates, quotes, mode);
  const { updated, updatedTheses } = await auth.withDb(async (tx) => {
    const updated = await batchUpdatePriceAnchors(tx, auth.user.id, edits);
    return { updated, updatedTheses: await listTheses(tx, auth.user.id) };
  });
  const skippedTickers = selection.filter((c) => !updated.has(c.thesisId)).map((c) => c.ticker);
  return jsonOk(
    RefreshPricesResponseSchema.parse({
      updatedTheses,
      updatedCount: updated.size,
      skippedTickers,
      sessionMode: mode,
      quotes,
      notice: buildRefreshNotice(updated.size, skippedTickers),
    }),
    startedAt,
  );
}
