import { buildAuthUrl } from "./safe-redirect";

export const SESSION_EXPIRED_MESSAGE = "登录已过期，未保存的草稿已留在本机，正在跳转登录。";

const PUBLIC_PAGE_RE = /^\/(?:login|register|sample)(?:\/|$)/;
const SELF_HANDLED_API_RE = /^\/api\/(?:auth|telemetry)\//;

type DraftFlusher = () => void;
const flushers = new Set<DraftFlusher>();
let redirecting = false;

export function registerSessionExpiryFlusher(flush: DraftFlusher): () => void {
  flushers.add(flush);
  return () => {
    flushers.delete(flush);
  };
}

export function isSessionExpiry(url: string, status: number): boolean {
  if (status !== 401) return false;
  const path = url.startsWith("http") ? new URL(url).pathname : url;
  return !SELF_HANDLED_API_RE.test(path);
}

export function handleSessionExpired(): boolean {
  if (typeof window === "undefined") return false;
  if (redirecting) return true;
  if (PUBLIC_PAGE_RE.test(window.location.pathname)) return false;
  redirecting = true;
  for (const flush of flushers) {
    try {
      flush();
    } catch (err) {
      void err;
    }
  }
  window.location.assign(buildAuthUrl("login", window.location.pathname + window.location.search));
  return true;
}

export function resetSessionExpiryForTests() {
  redirecting = false;
  flushers.clear();
}
