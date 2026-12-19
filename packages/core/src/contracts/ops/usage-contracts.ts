import { z } from "zod";
import { templateRoutePath } from "./health-contracts";
import { USAGE_BATCH_MAX, USAGE_COUNT_MAX, USAGE_KINDS, type UsageKind } from "./usage-limits";

const USAGE_NAME_RE = /^[A-Za-z0-9/[\]?=_.:-]{1,120}$/;
const ACTION_ID_SEGMENT_RE = /[^\x20-\x7E]|^(?=.*\d)[A-Za-z0-9_]{6,}$/;

function templateActionName(raw: string): string {
  const [scope, ...rest] = raw.split(":");
  const id = rest.length > 0 ? rest.join(":") : scope;
  const templated = (id ?? "")
    .split("-")
    .map((seg) => (ACTION_ID_SEGMENT_RE.test(seg) ? "[id]" : seg))
    .join("-");
  return rest.length > 0 ? `${scope}:${templated}` : templated;
}

export function normalizeUsageName(kind: UsageKind, raw: string): string | null {
  const trimmed = raw.trim();
  if (kind === "action") {
    const name = templateActionName(trimmed);
    return USAGE_NAME_RE.test(name) ? name : null;
  }
  const [path = "/", query = ""] = trimmed.split("?");
  const step = Number(new URLSearchParams(query).get("step"));
  const template = templateRoutePath(path);
  const name =
    Number.isInteger(step) && step >= 1 && step <= 5 ? `${template}?step=${step}` : template;
  return USAGE_NAME_RE.test(name) ? name : null;
}

export const UsageEventSchema = z
  .object({
    kind: z.enum(USAGE_KINDS),
    name: z.string().trim().min(1).max(200),
    count: z.number().int().min(1).max(USAGE_COUNT_MAX),
  })
  .strict();
export type UsageEvent = z.infer<typeof UsageEventSchema>;

export const UsageBatchRequestSchema = z
  .object({ events: z.array(UsageEventSchema).min(1).max(USAGE_BATCH_MAX) })
  .strict();
export type UsageBatchRequest = z.infer<typeof UsageBatchRequestSchema>;

export const UsageAckSchema = z.object({ accepted: z.number().int().nonnegative() });
