const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const STALE_ALERT_MS = 3 * DAY;

export function formatAge(iso: string, now = Date.now()): string | null {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const ms = Math.max(0, now - at);
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MINUTE))} 分钟前`;
  if (ms < DAY) return `${Math.round(ms / HOUR)} 小时前`;
  return `${Math.round(ms / DAY)} 天前`;
}

export function isOlderThan(iso: string, ms: number, now = Date.now()): boolean {
  const at = Date.parse(iso);
  return !Number.isNaN(at) && now - at > ms;
}
