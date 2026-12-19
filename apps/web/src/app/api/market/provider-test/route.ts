import { testMarketProviderConnection } from "@kanon/ai";
import { MarketProviderTestRequestSchema, MarketProviderTestResponseSchema } from "@kanon/core";
import { requireWorkspaceContext } from "../../_lib/auth-session";
import { jsonOk, readValidatedBody } from "../../_lib/http";
import { checkPrincipalRateLimit, verifySameOrigin } from "../../_lib/request-guards";

export const dynamic = "force-dynamic";

const PROVIDER_TEST_POLICY = {
  bucket: "market_provider_test",
  maxRequests: 20,
  windowMs: 60 * 1000,
};

export async function POST(request: Request) {
  const startedAt = performance.now();
  const originErr = verifySameOrigin(request, startedAt);
  if (originErr) return originErr;
  const auth = await requireWorkspaceContext(startedAt);
  if (!auth.ok) return auth.response;
  const rateErr = await checkPrincipalRateLimit(auth.user.id, PROVIDER_TEST_POLICY, startedAt);
  if (rateErr) return rateErr;

  const parsed = await readValidatedBody(
    request,
    startedAt,
    MarketProviderTestRequestSchema,
    "行情通道参数无效。",
  );
  if (!parsed.ok) return parsed.response;

  const result = await testMarketProviderConnection({
    provider: parsed.data.provider,
    apiKey: parsed.data.apiKey,
    ticker: parsed.data.ticker,
  });

  return jsonOk(MarketProviderTestResponseSchema.parse(result), startedAt);
}
