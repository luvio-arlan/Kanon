import {
  type CreateMcpConnectionRequest,
  DeleteOkResponseSchema,
  McpConnectionResponseSchema,
  McpConnectionsResponseSchema,
  type UpdateMcpConnectionRequest,
} from "@kanon/core";
import { kanonFetch } from "@/shared/lib/kanon-fetch";

const PATH = "/api/mcp/connections";
const CONNECT_TIMEOUT_MS = 55_000;

export const apiListMcpConnections = () => kanonFetch(PATH, McpConnectionsResponseSchema);

export const apiCreateMcpConnection = (body: CreateMcpConnectionRequest) =>
  kanonFetch(PATH, McpConnectionResponseSchema, {
    method: "POST",
    body,
    timeoutMs: CONNECT_TIMEOUT_MS,
  });

export const apiUpdateMcpConnection = (body: UpdateMcpConnectionRequest) =>
  kanonFetch(PATH, McpConnectionResponseSchema, {
    method: "PATCH",
    body,
    timeoutMs: CONNECT_TIMEOUT_MS,
  });

export const apiDeleteMcpConnection = (id: string) =>
  kanonFetch(`${PATH}?id=${encodeURIComponent(id)}`, DeleteOkResponseSchema, { method: "DELETE" });
