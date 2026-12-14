import { AgentStreamEventSchema } from "@kanon/core";
import { expect, test } from "@playwright/test";
import { kanonStream } from "../../src/shared/lib/kanon-fetch";

async function readStream(stream: ReadableStream<Uint8Array>) {
  const original = globalThis.fetch;
  const messages: string[] = [];
  try {
    globalThis.fetch = async () => new Response(stream);
    await kanonStream("/api/ai/agent", AgentStreamEventSchema, {
      signal: new AbortController().signal,
      headers: {},
      body: {},
      onEvent(event) {
        if (event.type !== "error") return;
        messages.push(event.message);
        return "stop";
      },
    });
    return messages;
  } finally {
    globalThis.fetch = original;
  }
}

test("agent stream preserves split UTF-8 and multiline SSE across line endings", async () => {
  for (const end of ["\n", "\r\n", "\r"]) {
    const raw = [
      ": ping",
      "",
      "data:invalid",
      "",
      'data:{"type":"error"}',
      "",
      'data:{"type":"error",',
      "id: 3",
      'data: "message":"请重试"}',
      "",
      "",
    ].join(end);
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of new TextEncoder().encode(raw)) controller.enqueue(Uint8Array.of(byte));
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(await readStream(stream)).toEqual(["请重试"]);
    expect(cancelled).toBe(true);
  }
});

test("agent stream stops on the first outcome and handles a final unterminated event", async () => {
  const data = 'data: {"type":"error","message":"失败"}';
  for (const raw of [data, `${data}\n\n${data}\n\n`]) {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(raw));
        controller.close();
      },
    });
    expect(await readStream(stream)).toEqual(["失败"]);
  }
});
