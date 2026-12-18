import { type MarketDataSource, MarketQuotesResponseSchema } from "@kanon/core";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk } from "../../_lib/http";
import { parseMarketHeaders } from "../../_lib/market-headers";
import { checkPrincipalRateLimit } from "../../_lib/request-guards";
import { resolveLiveQuotes } from "../_live-quotes";

export const dynamic = "force-dynamic";

const QUOTES_RATE_POLICY = { bucket: "market_quotes", maxRequests: 60, windowMs: 60 * 1000 };

const MAX_QUOTE_TICKERS = 60;

function parseTickerList(raw: string | null): { tickers: string[]; rejected: string[] } {
  if (!raw) return { tickers: [], rejected: [] };
  const all = [
    ...new Set(
      raw
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  const valid = all.filter((s) => /^[A-Z0-9.-]{1,10}$/.test(s));
  const invalid = all.filter((s) => !/^[A-Z0-9.-]{1,10}$/.test(s));
  return {
    tickers: valid.slice(0, MAX_QUOTE_TICKERS),
    rejected: [...invalid, ...valid.slice(MAX_QUOTE_TICKERS)],
  };
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, QUOTES_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;

  const url = new URL(request.url);
  const { tickers, rejected } = parseTickerList(url.searchParams.get("tickers"));
  if (tickers.length === 0) {
    return jsonError("请提供有效的美股代码列表（如 tickers=NVDA,MU）。", 400, startedAt, "INVALID");
  }
  const { quotes, missingTickers } = await resolveLiveQuotes({
    withDb: auth.withDb,
    tickers,
    creds: parseMarketHeaders(request),
    bypassCache: url.searchParams.get("refresh") === "1",
  });
  const firstQuote = Object.values(quotes)[0];
  const activeSource: MarketDataSource | "none" = firstQuote?.source ?? "none";

  return jsonOk(
    MarketQuotesResponseSchema.parse({
      quotes,
      missingTickers: [...missingTickers, ...rejected],
      activeSource,
      fetchedAt: new Date().toISOString(),
    }),
    startedAt,
  );
}
