import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { kanonStream } from "./kanon-fetch";

const TestEventSchema = z.object({ type: z.enum(["ping", "done"]), n: z.number() });

function makeSseResponse(chunks: string[], delayMs = 0): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

test("kanonStream dispatches valid events and reports schema parse errors", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    makeSseResponse([
      'data: {"type":"ping","n":1}\n\n',
      'data: {"type":"bad","n":"oops"}\n\n',
      'data: {"type":"done","n":2}\n\n',
    ]);
  try {
    const events: Array<{ type: string; n: number }> = [];
    const parseErrors: string[] = [];
    const err = await kanonStream("/api/test", TestEventSchema, {
      signal: new AbortController().signal,
      headers: {},
      body: {},
      onEvent(evt) {
        events.push(evt);
        return evt.type === "done" ? "stop" : undefined;
      },
      onParseError(msg) {
        parseErrors.push(msg);
      },
    });
    assert.equal(err, null);
    assert.deepEqual(events, [
      { type: "ping", n: 1 },
      { type: "done", n: 2 },
    ]);
    assert.equal(parseErrors.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("kanonStream aborts stalled stream on idleTimeoutMs watchdog", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        init?.signal?.addEventListener("abort", () => {
          try {
            controller.error(new DOMException("aborted", "AbortError"));
          } catch {}
        });
      },
    });
    return new Response(stream, { status: 200 });
  };
  try {
    const err = await kanonStream("/api/test", TestEventSchema, {
      signal: new AbortController().signal,
      headers: {},
      body: {},
      idleTimeoutMs: 40,
      onEvent: () => undefined,
    });
    assert.equal(err, "流式响应超时，请点击重试");
  } finally {
    globalThis.fetch = origFetch;
  }
});
