import { z } from "zod";

export const MCP_TOOL_LIMIT = 64;
export const MCP_TOOL_NAME_MAX = 128;

export const McpAuthKindSchema = z.enum(["none", "bearer", "oauth"]);
export type McpAuthKind = z.infer<typeof McpAuthKindSchema>;

export const McpConnectionStatusSchema = z.enum(["connected", "needs_auth", "error"]);
export type McpConnectionStatus = z.infer<typeof McpConnectionStatusSchema>;

export const McpRemoteToolSchema = z.object({
  name: z.string().min(1).max(MCP_TOOL_NAME_MAX),
  description: z.string().max(600),
  inputSchema: z.record(z.string(), z.unknown()),
  readOnly: z.boolean(),
  allowed: z.boolean(),
});
export type McpRemoteTool = z.infer<typeof McpRemoteToolSchema>;

export const McpToolSummarySchema = McpRemoteToolSchema.omit({ inputSchema: true });
export type McpToolSummary = z.infer<typeof McpToolSummarySchema>;

export const McpConnectionSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.string().min(1),
  authKind: McpAuthKindSchema,
  status: McpConnectionStatusSchema,
  tokenHint: z.string().nullable(),
  enabled: z.boolean(),
  serverName: z.string().nullable(),
  tools: z.array(McpToolSummarySchema),
  lastCheckedAt: z.string().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.string().min(1),
});
export type McpConnectionSummary = z.infer<typeof McpConnectionSummarySchema>;

export const CreateMcpConnectionRequestSchema = z.object({
  name: z.string().trim().min(1, "请填写连接名称。").max(40, "连接名称不超过 40 个字符。"),
  url: z.string().trim().min(8, "请填写 MCP 服务地址。").max(500, "服务地址过长。"),
  token: z.string().trim().max(4096, "访问令牌过长。").optional(),
});
export type CreateMcpConnectionRequest = z.infer<typeof CreateMcpConnectionRequestSchema>;

export const UpdateMcpConnectionRequestSchema = z.object({
  id: z.string().min(1).max(80),
  enabled: z.boolean().optional(),
  allowedTools: z.array(z.string().min(1).max(MCP_TOOL_NAME_MAX)).max(MCP_TOOL_LIMIT).optional(),
  refresh: z.boolean().optional(),
});
export type UpdateMcpConnectionRequest = z.infer<typeof UpdateMcpConnectionRequestSchema>;

export const McpConnectionsResponseSchema = z.object({
  connections: z.array(McpConnectionSummarySchema),
  limit: z.number().int().nonnegative(),
});
export type McpConnectionsResponse = z.infer<typeof McpConnectionsResponseSchema>;

export const McpConnectionResponseSchema = z.object({
  connection: McpConnectionSummarySchema,
  authorizeUrl: z.string().nullable(),
});
export type McpConnectionResponse = z.infer<typeof McpConnectionResponseSchema>;
