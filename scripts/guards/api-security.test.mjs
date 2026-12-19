import assert from "node:assert/strict";
import test from "node:test";
import { checkRouteRateLimitPlacement } from "./api-security.mjs";

const RISK = "apps/web/src/app/api/portfolio/risk/route.ts";

test("flags IP rate limits that run before workspace auth", () => {
  const bad = `export async function POST(request) {
  const rateErr = await checkPersistentRateLimit(request, POLICY, startedAt);
  const auth = await requireWorkspaceContext(startedAt);
}`;
  const good = `export async function POST(request) {
  const auth = await requireWorkspaceContext(startedAt);
  const rateErr = await checkPrincipalRateLimit(auth.user.id, POLICY, startedAt);
}`;
  assert.match(checkRouteRateLimitPlacement("x/route.ts", bad).join(), /api-rate-limit-after-auth/);
  assert.deepEqual(checkRouteRateLimitPlacement("x/route.ts", good), []);
});

test("requires heavy read GET handlers to rate-limit", () => {
  const bare = `export async function GET() {
  const auth = await requireWorkspaceContext(startedAt);
}`;
  const limited = `export async function GET() {
  const auth = await requireWorkspaceContext(startedAt);
  const rateErr = await checkReadRateLimit(auth.user.id, "portfolio_risk", startedAt);
}`;
  assert.match(checkRouteRateLimitPlacement(RISK, bare).join(), /api-read-rate-limit/);
  assert.deepEqual(checkRouteRateLimitPlacement(RISK, limited), []);
  assert.deepEqual(checkRouteRateLimitPlacement("other/route.ts", bare), []);
});
