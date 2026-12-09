import { z } from "zod";

export interface DisciplineSignal {
  key: string | null;
  fire: boolean;
  severity: "critical" | "warn" | "info";
  title: string;
  body: string;
}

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
