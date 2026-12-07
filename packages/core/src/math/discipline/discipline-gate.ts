import { z } from "zod";

/**
 * WP3 discipline alerts share one shape: a state `key` (null = condition clear) and whether the move
 * from the previous key is a new event worth one inbox line. Copy states facts only — never advice.
 */
export interface DisciplineSignal {
  key: string | null;
  fire: boolean;
  severity: "critical" | "warn" | "info";
  title: string;
  body: string;
}

/** Last observed key per target plus the UTC day it last fired. */
export interface DisciplineMark {
  key: string | null;
  day: string | null;
}

const DisciplineMarksSchema = z.record(
  z.string(),
  z.object({ key: z.string().nullable(), day: z.string().nullable() }),
);

export function quietSignal(key: string | null): DisciplineSignal {
  return { key, fire: false, severity: "info", title: "", body: "" };
}

/** Parses `alert_rules.last_state` for WP3 kinds; legacy or malformed values start from a clean slate. */
export function parseDisciplineMarks(raw: string | null): Record<string, DisciplineMark> {
  if (!raw?.startsWith("{")) return {};
  try {
    const parsed = DisciplineMarksSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch (err) {
    void err;
    return {};
  }
}

/**
 * Same rule, same target, same UTC day → at most one alert. A gated event keeps the previous key so the
 * transition is re-detected tomorrow instead of being silently swallowed.
 */
export function applyDailyGate(
  prev: DisciplineMark | undefined,
  signal: Pick<DisciplineSignal, "key" | "fire">,
  day: string,
): { fire: boolean; next: DisciplineMark } {
  const prevDay = prev?.day ?? null;
  if (signal.fire && prevDay === day) {
    return { fire: false, next: { key: prev?.key ?? null, day: prevDay } };
  }
  if (signal.fire) return { fire: true, next: { key: signal.key, day } };
  return { fire: false, next: { key: signal.key, day: prevDay } };
}
