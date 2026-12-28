import {
  extractJsonMiddleware,
  extractReasoningMiddleware,
  type LanguageModelMiddleware,
} from "ai";

function jsonInstruction(schema: unknown): string {
  const shape = schema ? `，且必须符合以下 JSON Schema：\n${JSON.stringify(schema)}` : "";
  return `只输出一个 JSON 对象，不要 Markdown 代码块或额外说明${shape}`;
}

const jsonObjectMiddleware: LanguageModelMiddleware = {
  specificationVersion: "v4",
  transformParams: async ({ params }) => {
    const format = params.responseFormat;
    if (format?.type !== "json") return params;
    const instruction = jsonInstruction(format.schema);
    const [first, ...rest] = params.prompt;
    const prompt =
      first?.role === "system"
        ? [{ ...first, content: `${first.content}\n\n${instruction}` }, ...rest]
        : [{ role: "system" as const, content: instruction }, ...params.prompt];
    return { ...params, prompt, responseFormat: { type: "json" } };
  },
};

const VERIFIED_JSON_SCHEMA_HOSTS: ReadonlySet<string> = new Set(["api.deepseek.com"]);

export function compatibleEndpointMiddleware(hostname: string): LanguageModelMiddleware[] {
  return [
    extractJsonMiddleware(),
    extractReasoningMiddleware({ tagName: "think" }),
    ...(VERIFIED_JSON_SCHEMA_HOSTS.has(hostname) ? [] : [jsonObjectMiddleware]),
  ];
}
