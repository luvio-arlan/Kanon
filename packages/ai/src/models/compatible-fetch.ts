import { z } from "zod";

const ToolCallSchema = z.looseObject({ id: z.string() });
const MessageSchema = z.looseObject({
  tool_calls: z.array(ToolCallSchema).nullish(),
  reasoning_content: z.string().nullish(),
});
const RequestSchema = z.looseObject({ model: z.string(), messages: z.array(MessageSchema) });
const ResponseSchema = z.looseObject({
  choices: z.array(z.looseObject({ message: MessageSchema.optional() })),
});

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (err) {
    void err;
    return null;
  }
}

export function vendorBodyFields(hostname: string, model: string): Record<string, unknown> {
  if (hostname === "api.deepseek.com") return { thinking: { type: "disabled" } };
  if (hostname.endsWith(".aliyuncs.com") && /^qwen/i.test(model)) return { enable_thinking: false };
  if (/\.(?:moonshot|kimi)\.\w+$/.test(hostname) && /^kimi-k3/i.test(model))
    return { reasoning_effort: "low" };
  return {};
}

function rewriteRequest(body: string, hostname: string, reasoning: ReadonlyMap<string, string>) {
  const parsed = RequestSchema.safeParse(parseJson(body));
  if (!parsed.success) return body;
  const messages = parsed.data.messages.map((message) => {
    const saved = reasoning.get(message.tool_calls?.[0]?.id ?? "");
    return saved && !message.reasoning_content ? { ...message, reasoning_content: saved } : message;
  });
  return JSON.stringify({
    ...parsed.data,
    ...vendorBodyFields(hostname, parsed.data.model),
    messages,
  });
}

async function rememberReasoning(response: Response, reasoning: Map<string, string>) {
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
  const parsed = ResponseSchema.safeParse(parseJson(await response.clone().text()));
  const message = parsed.success ? parsed.data.choices[0]?.message : undefined;
  const callId = message?.tool_calls?.[0]?.id;
  if (callId && message?.reasoning_content) reasoning.set(callId, message.reasoning_content);
}

export function createCompatibleFetch(baseFetch: typeof fetch, hostname: string): typeof fetch {
  const reasoning = new Map<string, string>();
  return async (input, init) => {
    const body =
      typeof init?.body === "string" ? rewriteRequest(init.body, hostname, reasoning) : init?.body;
    const response = await baseFetch(input, { ...init, body });
    await rememberReasoning(response, reasoning);
    return response;
  };
}
