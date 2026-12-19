import {
  normalizeUsageName,
  USAGE_BATCH_MAX,
  USAGE_COUNT_MAX,
  UsageAckSchema,
  type UsageKind,
} from "@kanon/core";
import type { CommandActionGroup } from "@kanon/ui";

const PUBLIC_PREFIXES = ["/login", "/register", "/sample"];
const pending = new Map<string, { kind: UsageKind; name: string; count: number }>();
const preferenceKey = "kanon-usage-disabled";
let sending = false;
export function usageEnabled() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(preferenceKey) !== "1";
  } catch {
    return false;
  }
}
export function setUsageEnabled(enabled: boolean) {
  if (!enabled) pending.clear();
  window.localStorage.setItem(preferenceKey, enabled ? "0" : "1");
}
export function clearPendingUsage() {
  pending.clear();
}

let transport: Promise<typeof import("./kanon-fetch")> | null = null;

export function preloadUsageTransport(): Promise<typeof import("./kanon-fetch")> {
  transport ??= import("./kanon-fetch");
  return transport;
}

export function isTrackedPath(pathname: string): boolean {
  return !PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function trackUsage(kind: UsageKind, raw: string): void {
  if (!usageEnabled() || !isTrackedPath(window.location.pathname)) return;
  const name = normalizeUsageName(
    kind,
    kind === "view" ? raw.replace(/^\/thesis\/[^/?]+/, "/thesis/[id]") : raw,
  );
  if (!name) return;
  const key = `${kind}:${name}`;
  const prior = pending.get(key);
  if (prior) prior.count = Math.min(prior.count + 1, USAGE_COUNT_MAX);
  else if (pending.size < USAGE_BATCH_MAX * 4) pending.set(key, { kind, name, count: 1 });
}

export async function flushUsage() {
  if (sending || pending.size === 0) return;
  if (!usageEnabled() || !isTrackedPath(window.location.pathname)) return pending.clear();
  sending = true;
  const batch = [...pending.entries()].slice(0, USAGE_BATCH_MAX);
  const events = batch.map(([, event]) => ({ ...event }));
  try {
    const { kanonFetch } = await preloadUsageTransport();
    if (!usageEnabled() || !batch.every(([key, entry]) => pending.get(key) === entry)) return;
    const res = await kanonFetch("/api/telemetry/usage", UsageAckSchema, {
      method: "POST",
      body: { events },
      keepalive: true,
    });
    if (!res.ok && ![400, 401, 403].includes(res.status)) return;
    batch.forEach(([key, entry], i) => {
      if (pending.get(key) !== entry) return;
      entry.count -= events[i]?.count ?? 0;
      if (entry.count <= 0) pending.delete(key);
    });
  } catch (error) {
    void error;
    transport = null;
  } finally {
    sending = false;
  }
}

export function withCommandUsage(groups: CommandActionGroup[]): CommandActionGroup[] {
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      onSelect: () => {
        trackUsage("action", `cmd:${item.id}`);
        item.onSelect();
      },
    })),
  }));
}
