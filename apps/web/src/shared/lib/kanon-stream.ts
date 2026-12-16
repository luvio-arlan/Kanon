export interface SafeParseSchema<T> {
  safeParse: (
    input: unknown,
  ) =>
    | { success: true; data: T }
    | { success: false; error: { issues: readonly { message: string }[] } };
}

export function parseValidatedJson<T>(
  raw: string,
  schema: SafeParseSchema<T>,
): { ok: true; data: T } | { ok: false; error: string } {
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "JSON 解析失败" };
  }
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "响应结构校验失败" };
  }
  return { ok: true, data: parsed.data };
}

export function createSseParser<T>(
  schema: SafeParseSchema<T>,
  onEvent: (evt: T) => "stop" | undefined,
  onParseError?: (error: string) => void,
) {
  let data: string[] = [];
  let line = "";
  let afterCr = false;
  function consumeLine(text: string) {
    if (text.startsWith("data:")) data.push(text.slice(text[5] === " " ? 6 : 5));
    if (text === "data") data.push("");
    if (text || !data.length) return false;
    const parsed = parseValidatedJson(data.join("\n"), schema);
    data = [];
    if (!parsed.ok) {
      onParseError?.(parsed.error);
      return false;
    }
    return onEvent(parsed.data) === "stop";
  }
  return (chunk: string) => {
    if (!chunk) return false;
    const text = afterCr ? chunk.replace(/^\n/, "") : chunk;
    afterCr = chunk.endsWith("\r");
    let start = 0;
    for (const match of text.matchAll(/\r\n|\r|\n/g)) {
      if (consumeLine(line + text.slice(start, match.index))) return true;
      line = "";
      start = match.index + match[0].length;
    }
    line += text.slice(start);
    return false;
  };
}

export function createIdleWatchdog(timeoutMs: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const reset = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), timeoutMs);
  };
  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  reset();
  return { signal: controller.signal, reset, clear };
}

export async function consumeSseBody(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  resetIdle: () => void,
  parse: (chunk: string) => boolean,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      resetIdle();
      if (signal.aborted) break;
      if (done) {
        parse(`${decoder.decode()}\n\n`);
        break;
      }
      if (parse(decoder.decode(value, { stream: true }))) break;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
