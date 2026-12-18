import { isIP } from "node:net";
import { consumePersistentRateLimit, type KanonDb } from "@kanon/core/db";
import type { NextResponse } from "next/server";
import { withSystemDb } from "./db-context";
import { jsonError } from "./http";

interface RateBucketState {
  count: number;
  resetAt: number;
}

export interface RateLimitPolicy {
  bucket: string;
  maxRequests: number;
  windowMs: number;
}

declare global {
  var __kanonRateBuckets: Map<string, RateBucketState> | undefined;
}

function getRateStore(): Map<string, RateBucketState> {
  if (!globalThis.__kanonRateBuckets) {
    globalThis.__kanonRateBuckets = new Map();
  }
  return globalThis.__kanonRateBuckets;
}

const MAX_MEM_RATE_BUCKETS = 10_000;

function sanitizeIp(raw: string | null, fromRight = false): string | null {
  if (!raw) return null;
  const parts = raw.split(",");
  const picked = (fromRight ? parts[parts.length - 1] : parts[0])?.trim() ?? "";
  return isIP(picked) > 0 ? picked : null;
}

function isTrustedProxyEnv(): boolean {
  return process.env.VERCEL === "1" || process.env.KANON_TRUST_PROXY === "1";
}

export function extractClientIp(request: Request): string {
  if (!isTrustedProxyEnv()) return "local";
  if (process.env.VERCEL === "1") {
    return (
      sanitizeIp(request.headers.get("x-vercel-forwarded-for")) ??
      sanitizeIp(request.headers.get("x-real-ip")) ??
      "local"
    );
  }
  return (
    sanitizeIp(request.headers.get("x-real-ip")) ??
    sanitizeIp(request.headers.get("x-forwarded-for"), true) ??
    "local"
  );
}

function pruneExpiredBuckets(store: Map<string, RateBucketState>, now: number): void {
  if (store.size >= 500) {
    for (const [key, state] of store.entries()) {
      if (state.resetAt <= now) store.delete(key);
    }
  }
  while (store.size >= MAX_MEM_RATE_BUCKETS) {
    const oldest = store.keys().next().value;
    if (!oldest) break;
    store.delete(oldest);
  }
}

function checkRateLimitByKey(
  key: string,
  policy: RateLimitPolicy,
  startedAt: number,
): NextResponse | null {
  const now = Date.now();
  const store = getRateStore();
  pruneExpiredBuckets(store, now);
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + policy.windowMs });
    return null;
  }
  if (existing.count >= policy.maxRequests) {
    const retrySec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    const res = jsonError(
      `请求过于频繁，请 ${retrySec} 秒后再试。`,
      429,
      startedAt,
      "RATE_LIMITED",
    );
    res.headers.set("Retry-After", String(retrySec));
    return res;
  }
  existing.count += 1;
  return null;
}

async function consumeRateBucket(
  bucketKey: string,
  policy: RateLimitPolicy,
  startedAt: number,
): Promise<NextResponse | null> {
  try {
    const res = await withSystemDb("rate_limit", (tx) =>
      consumePersistentRateLimit(tx, {
        bucketKey,
        maxRequests: policy.maxRequests,
        windowMs: policy.windowMs,
      }),
    );
    if (res.allowed) return null;
    const response = jsonError(
      `请求过于频繁，请 ${res.retryAfterSec} 秒后再试。`,
      429,
      startedAt,
      "RATE_LIMITED",
    );
    response.headers.set("Retry-After", String(res.retryAfterSec));
    return response;
  } catch (err) {
    void err;
    return checkRateLimitByKey(bucketKey, policy, startedAt);
  }
}

export async function checkPersistentRateLimit(
  request: Request,
  policy: RateLimitPolicy,
  startedAt: number,
  extraKey?: string,
): Promise<NextResponse | null> {
  const ip = extractClientIp(request);
  const bucketKey = extraKey ? `${policy.bucket}:${ip}:${extraKey}` : `${policy.bucket}:${ip}`;
  return consumeRateBucket(bucketKey, policy, startedAt);
}

export async function checkPrincipalRateLimit(
  principalId: string,
  policy: RateLimitPolicy,
  startedAt: number,
): Promise<NextResponse | null> {
  return consumeRateBucket(`${policy.bucket}:principal:${principalId}`, policy, startedAt);
}

function matchesRequestHost(request: Request): boolean {
  const rawHost = isTrustedProxyEnv()
    ? request.headers.get("x-forwarded-host") || request.headers.get("host") || ""
    : request.headers.get("host") || "";
  const host = rawHost.split(",")[0]?.trim() ?? "";
  const candidate = request.headers.get("origin")?.trim() || request.headers.get("referer")?.trim();
  if (!candidate || !host) return true;
  try {
    return new URL(candidate).host.toLowerCase() === host.toLowerCase();
  } catch (err) {
    void err;
    return false;
  }
}

export function verifySameOrigin(
  request: Request,
  startedAt: number,
  options?: { allowBearerBypass?: boolean },
): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return jsonError(
      "跨站请求来源校验未通过，请刷新页面后重试。",
      403,
      startedAt,
      "ORIGIN_MISMATCH",
    );
  }
  const hasBearer = /^bearer\s+\S/i.test(request.headers.get("authorization")?.trim() ?? "");
  if (options?.allowBearerBypass && hasBearer) return null;
  if (matchesRequestHost(request)) return null;
  return jsonError("跨站请求来源校验未通过，请刷新页面后重试。", 403, startedAt, "ORIGIN_MISMATCH");
}

function waitMsWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error("Aborted"));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("Aborted"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function acquireSecGlobalSlot(
  signal?: AbortSignal,
  dbOverride?: KanonDb,
  maxPerSec = 8,
): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (signal?.aborted) throw signal.reason ?? new Error("Aborted");
    try {
      const res = dbOverride
        ? await consumePersistentRateLimit(dbOverride, {
            bucketKey: "sec:global",
            maxRequests: maxPerSec,
            windowMs: 1000,
          })
        : await withSystemDb("rate_limit", (tx) =>
            consumePersistentRateLimit(tx, {
              bucketKey: "sec:global",
              maxRequests: maxPerSec,
              windowMs: 1000,
            }),
          );
      if (res.allowed) return;
    } catch (err) {
      void err;
      return;
    }
    const jitterMs = Math.floor(Math.random() * 120);
    const waitMs = Math.max(25, 1000 - (Date.now() % 1000) + 15 + jitterMs);
    await waitMsWithSignal(waitMs, signal);
  }
}

const WRITE_RATE_POLICY: RateLimitPolicy = {
  bucket: "api_write",
  maxRequests: 240,
  windowMs: 60_000,
};

export async function checkWriteRateLimit(
  principalId: string,
  startedAt: number,
): Promise<NextResponse | null> {
  return checkPrincipalRateLimit(principalId, WRITE_RATE_POLICY, startedAt);
}
