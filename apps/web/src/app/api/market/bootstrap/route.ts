import { fetchMarketQuote, fetchMarketSparkline, fetchSecEdgarSnapshot } from "@kanon/ai";
import { MarketBootstrapResponseSchema, type MarketQuoteSnapshot } from "@kanon/core";
import { getSecSnapshotForUser, type KanonDb, upsertSecSnapshot } from "@kanon/core/db";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonError, jsonOk, resolveRequestId } from "../../_lib/http";
import { logStructuredApiEvent } from "../../_lib/logger";
import { parseMarketHeaders } from "../../_lib/market-headers";
import { checkPrincipalRateLimit } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BOOTSTRAP_RATE_POLICY = { bucket: "market_bootstrap", maxRequests: 25, windowMs: 60 * 1000 };

function latestAnnualEps(annuals: ReadonlyArray<{ dilutedEps: number | null }>): number | null {
  for (let i = annuals.length - 1; i >= 0; i -= 1) {
    const eps = annuals[i]?.dilutedEps;
    if (typeof eps === "number" && eps > 0) return eps;
  }
  return null;
}

function displayCompanyName(secName: string | undefined, quoteName: string | undefined): string {
  if (quoteName?.trim()) return quoteName.trim();
  const raw = secName?.trim() ?? "";
  if (raw === "" || raw !== raw.toUpperCase()) return raw;
  return raw
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
}

const quotedAmount = (value: number, currency: string) => `${currency} ${value.toFixed(2)}`;

function buildBootstrapNotice(
  years: number,
  latestEps: number | null,
  quote: MarketQuoteSnapshot | null,
) {
  const parts: string[] = [];
  if (years > 0) parts.push(`已匹配 ${years} 年 SEC 财务`);
  if (latestEps !== null) parts.push(`最新 EPS ${quotedAmount(latestEps, "USD")}`);
  if (quote) {
    const ext =
      quote.sessionState === "PRE" && quote.preMarketPrice
        ? `（盘前 ${quotedAmount(quote.preMarketPrice, quote.currency)}）`
        : quote.sessionState === "POST" && quote.postMarketPrice
          ? `（盘后 ${quotedAmount(quote.postMarketPrice, quote.currency)}）`
          : "";
    parts.push(`现价 ${quotedAmount(quote.regularPrice, quote.currency)}${ext}`);
  }
  return parts.length > 0
    ? parts.join(" · ")
    : "未自动检索到外部数据，请手动补全公司名称与当前参考价。";
}

async function resolveBootstrapSec(
  withDb: <T>(fn: (tx: KanonDb) => Promise<T>) => Promise<T>,
  secLive: Awaited<ReturnType<typeof fetchSecEdgarSnapshot>>,
  secCached: Awaited<ReturnType<typeof getSecSnapshotForUser>>,
) {
  if (secCached?.source === "manual-verified") return secCached;
  if (secLive.ok) return withDb((tx) => upsertSecSnapshot(tx, secLive.data));
  return secCached;
}

async function buildBootstrapPayload(
  request: Request,
  auth: Extract<Awaited<ReturnType<typeof requireWorkspaceContext>>, { ok: true }>,
  rawTicker: string,
) {
  const [secLive, quoteRes, secCached, sparkline] = await Promise.all([
    fetchSecEdgarSnapshot(rawTicker).catch(() => ({
      ok: false as const,
      error: "SEC_UPSTREAM_ERROR",
      errorKind: "transient" as const,
    })),
    fetchMarketQuote(rawTicker, { creds: parseMarketHeaders(request) }).catch(() => ({
      ok: false as const,
      quote: null,
    })),
    auth.withDb((tx) => getSecSnapshotForUser(tx, rawTicker, auth.user.id)),
    fetchMarketSparkline(rawTicker).catch(() => []),
  ]);
  const snapshot = await resolveBootstrapSec(auth.withDb, secLive, secCached);
  const quote = quoteRes.ok ? quoteRes.quote : null;
  const latestEps = latestAnnualEps(snapshot?.annuals ?? []);
  const years = snapshot?.annuals.length ?? 0;
  return MarketBootstrapResponseSchema.parse({
    ticker: rawTicker,
    companyName: displayCompanyName(snapshot?.entityName, quote?.companyName),
    currentPrice: quote?.effectivePrice ?? null,
    priceSource: quote?.source ?? "none",
    latestEps,
    secYearsCovered: years,
    secCached: Boolean(snapshot),
    notice: buildBootstrapNotice(years, latestEps, quote),
    quote,
    sparkline: sparkline.length >= 2 ? sparkline : undefined,
  });
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, BOOTSTRAP_RATE_POLICY, startedAt);
  if (rateErr) return rateErr;
  const rawTicker = new URL(request.url).searchParams.get("ticker")?.trim().toUpperCase() ?? "";
  if (!/^[A-Z0-9.-]{1,10}$/.test(rawTicker)) {
    return jsonError("请输入有效的美股代码（如 NVDA / AVGO）。", 400, startedAt, "INVALID");
  }

  try {
    return jsonOk(await buildBootstrapPayload(request, auth, rawTicker), startedAt);
  } catch (err) {
    logStructuredApiEvent({
      level: "error",
      requestId: resolveRequestId(),
      route: "/api/market/bootstrap",
      status: 500,
      durationMs: Math.round(performance.now() - startedAt),
      code: "BOOTSTRAP_FAILED",
      userId: auth.user.id,
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonError("检索标的外部行情失败，请稍后重试。", 500, startedAt, "BOOTSTRAP_FAILED");
  }
}
