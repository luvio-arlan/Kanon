import { USAGE_BATCH_MAX, USAGE_COUNT_MAX, type UsageKind } from "@kanon/core";
import type { CommandActionGroup } from "@kanon/ui";
import type { SafeParseSchema } from "./kanon-fetch";

const UsageAckSchema: SafeParseSchema<{ accepted: number }> = {
  safeParse: (input) =>
    typeof input === "object" &&
    input !== null &&
    typeof (input as { accepted?: unknown }).accepted === "number"
      ? { success: true, data: input as { accepted: number } }
      : { success: false, error: { issues: [{ message: "使用计数回执格式不正确" }] } },
};

const PUBLIC_PREFIXES = ["/login", "/register", "/sample"];
const pending = new Map<string, { kind: UsageKind; name: string; count: number }>();
let disabled = false;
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

export function trackUsage(kind: UsageKind, name: string): void {
  if (disabled || typeof window === "undefined" || !isTrackedPath(window.location.pathname)) return;
  const key = `${kind}\u0000${name}`;
  const prior = pending.get(key);
  if (prior) prior.count = Math.min(prior.count + 1, USAGE_COUNT_MAX);
  else pending.set(key, { kind, name, count: 1 });
}

export function flushUsage(): void {
  if (disabled || pending.size === 0) return;
  const events = [...pending.values()].slice(0, USAGE_BATCH_MAX);
  for (const event of events) pending.delete(`${event.kind}\u0000${event.name}`);
  void preloadUsageTransport()
    .then(({ kanonFetch }) =>
      kanonFetch("/api/telemetry/usage", UsageAckSchema, {
        method: "POST",
        body: { events },
        keepalive: true,
      }),
    )
    .then((res) => {
      if (!res.ok && (res.status === 401 || res.status === 403)) disabled = true;
    })
    .catch(() => undefined);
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
