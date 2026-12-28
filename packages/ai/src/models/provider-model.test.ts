import { APICallError, generateText, Output, stepCountIs, tool } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { describeModelFailure } from "./provider-error";
import { type ByokCredentials, createProviderModel } from "./provider-model";

vi.mock("node:dns/promises", () => ({
  default: { lookup: async () => [{ address: "93.184.216.34", family: 4 }] },
}));

type Body = Record<string, unknown> & { messages: Array<Record<string, unknown>> };
const bodies: Body[] = [];
let replies: Array<{ status?: number; json: unknown }> = [];

beforeEach(() => {
  bodies.length = 0;
  replies = [];
  vi.stubGlobal("fetch", async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    const reply = replies.shift() ?? { status: 500, json: {} };
    return Response.json(reply.json, { status: reply.status ?? 200 });
  });
});
afterEach(() => vi.unstubAllGlobals());

function chatReply(message: Record<string, unknown>, finish = "stop") {
  return {
    json: {
      id: "c1",
      created: 1,
      model: "m",
      choices: [{ index: 0, finish_reason: finish, message: { role: "assistant", ...message } }],
      usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
    },
  };
}

const output = Output.object({ schema: z.object({ answer: z.string() }) });
const ask = (byok: Omit<ByokCredentials, "apiKey">) =>
  generateText({
    model: createProviderModel({ ...byok, apiKey: "test-key" }),
    output,
    system: "你是助理",
    prompt: "问题",
    maxRetries: 0,
  });

describe("compatible endpoints", () => {
  it("asks for a plain JSON object, spells out the schema and strips code fences", async () => {
    replies = [chatReply({ content: '```json\n{"answer":"好"}\n```' })];
    const res = await ask({
      provider: "openai_compatible",
      model: "glm-5.4",
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    });
    expect(res.output).toEqual({ answer: "好" });
    expect(bodies[0]?.response_format).toEqual({ type: "json_object" });
    expect(String(bodies[0]?.messages[0]?.content)).toMatch(/你是助理[\s\S]*JSON[\s\S]*"answer"/);
  });

  it("keeps the verified schema mode on DeepSeek and turns its slow thinking off", async () => {
    replies = [chatReply({ content: '{"answer":"好"}' })];
    await ask({ provider: "openai_compatible" });
    expect(bodies[0]).toMatchObject({
      model: "deepseek-flash",
      thinking: { type: "disabled" },
      response_format: { type: "json_schema" },
    });
  });

  it("limits thinking on Qwen and Kimi with each vendor's own switch", async () => {
    replies = [
      chatReply({ content: '{"answer":"好"}' }),
      chatReply({ content: '{"answer":"好"}' }),
    ];
    await ask({
      provider: "openai_compatible",
      model: "qwen3.8-flash",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    });
    await ask({
      provider: "openai_compatible",
      model: "kimi-k3.1-pro",
      baseUrl: "https://api.moonshot.cn/v1",
    });
    expect(bodies[0]?.enable_thinking).toBe(false);
    expect(bodies[1]?.reasoning_effort).toBe("low");
  });

  it("returns reasoning_content with the tool call it belongs to", async () => {
    const call = { id: "call_1", type: "function", function: { name: "lookup", arguments: "{}" } };
    replies = [
      chatReply({ content: "", reasoning_content: "先查", tool_calls: [call] }, "tool_calls"),
      chatReply({ content: "完成" }),
    ];
    const res = await generateText({
      model: createProviderModel({
        provider: "openai_compatible",
        apiKey: "test-key",
        model: "glm-5.4",
        baseUrl: "https://open.bigmodel.cn/api/paas/v4",
      }),
      tools: {
        lookup: tool({ inputSchema: z.object({}), execute: async () => "ok" }),
      },
      stopWhen: stepCountIs(3),
      prompt: "查一下",
      maxRetries: 0,
    });
    expect(res.text).toBe("完成");
    expect(bodies[1]?.messages.find((m) => m.role === "assistant")).toMatchObject({
      reasoning_content: "先查",
    });
  });
});

describe("first-party providers", () => {
  it.each([
    ["anthropic", "claude-sonnet-5-5", ["output_config", "effort"]],
    ["anthropic", "claude-opus-5-6", ["output_config", "effort"]],
    ["openai", "gpt-5-mini", ["reasoning", "effort"]],
    ["gemini", "gemini-3.8-flash", ["generationConfig", "thinkingConfig", "thinkingLevel"]],
  ] as const)("asks %s %s for low reasoning", async (provider, model, path) => {
    await ask({ provider, model }).catch(() => undefined);
    const value = path.reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      bodies[0],
    );
    expect(value).toBe("low");
  });

  it("sends no reasoning switch to models that do not reason by default", async () => {
    await ask({ provider: "openai", model: "gpt-4.1" }).catch(() => undefined);
    expect(bodies[0]?.reasoning).toBeUndefined();
  });
});

describe("describeModelFailure", () => {
  const apiError = (statusCode: number) =>
    new APICallError({ message: "x", url: "https://x", requestBodyValues: {}, statusCode });

  it.each([
    [apiError(401), /密钥无效/],
    [apiError(402), /余额不足/],
    [apiError(404), /模型 ID/],
    [apiError(429), /限流/],
    [apiError(503), /暂时不可用（HTTP 503）/],
    [new DOMException("t", "TimeoutError"), /超时/],
    [new TypeError("fetch failed"), /无法连接/],
  ])("names the cause of %s", (err, reason) => {
    expect(describeModelFailure(err)).toMatch(reason);
  });

  it("reads the status of a real failed call", async () => {
    replies = [{ status: 402, json: { error: { message: "Insufficient Balance" } } }];
    const err = await ask({ provider: "openai_compatible" }).catch((e) => e);
    expect(describeModelFailure(err)).toMatch(/余额不足（HTTP 402）/);
  });
});
