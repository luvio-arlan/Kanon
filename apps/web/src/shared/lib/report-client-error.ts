import { templateRoutePath } from "@kanon/core";
import { z } from "zod";
import { kanonFetch } from "./kanon-fetch";

const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_KANON_BUILD_ID || "local";
const SUMMARY_MAX = 240;

const ClientErrorAckSchema = z.object({
  accepted: z.boolean(),
});

type ReportableError = Error & { digest?: string };
type ClientErrorKind = "render" | "fetch" | "unhandled";

function toHexDigest(raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function redactErrorText(raw: string): string {
  return raw
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\d+(?:\.\d+)?/g, "<n>")
    .replace(/\s+/g, " ")
    .trim();
}

function topStackFrame(stack: string | undefined): string {
  const frame = stack
    ?.split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("at ") || line.includes("@"));
  if (!frame) return "";
  return frame
    .replace(/^at\s+/, "")
    .replace(/\?[^\s)]*/g, "")
    .replace(/:\d+:\d+\)?$/, "")
    .replace(/^.*\/_next\/static\//, "");
}

export function buildClientErrorReport(
  error: ReportableError,
  kind: ClientErrorKind,
  component: string,
  route: string,
) {
  const name = error.name || "Error";
  const message = redactErrorText(error.message ?? "");
  const frame = redactErrorText(topStackFrame(error.stack));
  const signature = error.digest ?? `${name}|${message}|${frame}|${component}`;
  const summary = `${name}: ${message}${frame ? ` @ ${frame}` : ""}`.slice(0, SUMMARY_MAX);
  return {
    route,
    digest: toHexDigest(`${kind}|${signature}`),
    kind,
    buildId: CLIENT_BUILD_ID,
    component,
    summary,
  };
}

export function createReportThrottle(options: {
  dedupeMs: number;
  maxPerMinute: number;
  now?: () => number;
}) {
  const now = options.now ?? Date.now;
  const lastSentByDigest = new Map<string, number>();
  let sentTimes: number[] = [];
  return (digest: string): boolean => {
    const at = now();
    const last = lastSentByDigest.get(digest);
    if (last !== undefined && at - last < options.dedupeMs) return false;
    sentTimes = sentTimes.filter((t) => at - t < 60_000);
    if (sentTimes.length >= options.maxPerMinute) return false;
    sentTimes.push(at);
    lastSentByDigest.set(digest, at);
    return true;
  };
}

const shouldSendReport = createReportThrottle({ dedupeMs: 5 * 60_000, maxPerMinute: 10 });

export function reportClientError(
  error: ReportableError,
  kind: ClientErrorKind,
  component = "app",
): void {
  const route = typeof window === "undefined" ? "/" : templateRoutePath(window.location.pathname);
  const report = buildClientErrorReport(error, kind, component, route);
  if (!shouldSendReport(report.digest)) return;
  void kanonFetch("/api/telemetry/client-errors", ClientErrorAckSchema, {
    method: "POST",
    body: report,
  }).catch(() => undefined);
}
