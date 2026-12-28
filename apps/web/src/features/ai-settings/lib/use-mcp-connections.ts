import type { McpConnectionSummary, UpdateMcpConnectionRequest } from "@kanon/core";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { trackUsage } from "@/shared/lib/usage-tracker";
import {
  apiCreateMcpConnection,
  apiDeleteMcpConnection,
  apiListMcpConnections,
  apiUpdateMcpConnection,
} from "./mcp-connections-api";

export type McpConnectionsState = ReturnType<typeof useMcpConnections>;

function useConnectionList() {
  const [connections, setConnections] = useState<McpConnectionSummary[]>([]);
  const [limit, setLimit] = useState<number | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "failed">("loading");

  const reload = useCallback(async () => {
    const res = await apiListMcpConnections();
    if (res.ok) {
      setConnections(res.data.connections);
      setLimit(res.data.limit);
    }
    setPhase((prev) => (res.ok ? "ready" : prev === "ready" ? prev : "failed"));
  }, []);

  useEffect(() => {
    void reload();
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  const upsert = (next: McpConnectionSummary) =>
    setConnections((prev) =>
      prev.some((item) => item.id === next.id)
        ? prev.map((item) => (item.id === next.id ? next : item))
        : [...prev, next],
    );
  return { connections, setConnections, limit, phase, reload, upsert };
}

export function useMcpConnections() {
  const list = useConnectionList();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signInUrls, setSignInUrls] = useState<Record<string, string>>({});

  async function run<T>(id: string, task: () => Promise<T>): Promise<T> {
    setBusyId(id);
    try {
      return await task();
    } finally {
      setBusyId(null);
    }
  }

  function accept(connection: McpConnectionSummary, authorizeUrl: string | null) {
    list.upsert(connection);
    if (authorizeUrl) setSignInUrls((prev) => ({ ...prev, [connection.id]: authorizeUrl }));
  }

  async function connect(input: { name: string; url: string; token?: string }) {
    const res = await run("new", () => apiCreateMcpConnection(input));
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    trackUsage("action", "mcp:connect");
    accept(res.data.connection, res.data.authorizeUrl);
    toast.success(res.data.authorizeUrl ? "请登录该服务完成授权" : "已接入，Agent 可以使用了");
    return true;
  }

  async function update(input: UpdateMcpConnectionRequest) {
    const res = await run(input.id, () => apiUpdateMcpConnection(input));
    if (!res.ok) return void toast.error(res.error);
    accept(res.data.connection, res.data.authorizeUrl);
  }

  async function remove(id: string) {
    const res = await run(id, () => apiDeleteMcpConnection(id));
    if (!res.ok) return void toast.error(res.error);
    list.setConnections((prev) => prev.filter((item) => item.id !== id));
    toast.success("已移除，保存的授权也已删除");
  }

  return { ...list, busyId, signInUrls, connect, update, remove };
}
