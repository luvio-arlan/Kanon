"use client";

import type { McpConnectionSummary } from "@kanon/core";
import { Button, buttonVariants, cn, DisciplineSwitch } from "@kanon/ui";
import { IconChevronDown, IconExternalLink, IconRefresh, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import type { McpConnectionsState } from "../../lib/use-mcp-connections";

function describeStatus(connection: McpConnectionSummary): { text: string; tone: string } {
  if (connection.status === "needs_auth") {
    return { text: connection.lastError ?? "等待登录授权", tone: "bg-status-warn" };
  }
  if (connection.status === "error") {
    return { text: connection.lastError ?? "暂时无法连接", tone: "bg-status-fail" };
  }
  const allowed = connection.tools.filter((tool) => tool.allowed).length;
  if (!connection.enabled) return { text: "已暂停，Agent 不会使用", tone: "bg-ink-muted" };
  return {
    text: `Agent 可用 ${allowed} 个工具，共 ${connection.tools.length} 个`,
    tone: allowed > 0 ? "bg-status-pass" : "bg-ink-muted",
  };
}

function ToolPermissions(p: { connection: McpConnectionSummary; state: McpConnectionsState }) {
  const { connection, state } = p;
  function toggle(name: string, allowed: boolean) {
    const allowedTools = connection.tools
      .filter((tool) => (tool.name === name ? allowed : tool.allowed))
      .map((tool) => tool.name);
    void state.update({ id: connection.id, allowedTools });
  }
  return (
    <ul className="kanon-scroll-thin max-h-72 divide-y divide-hairline overflow-y-auto border-t border-hairline">
      {connection.tools.map((tool) => (
        <li key={tool.name} className="px-4 py-3">
          <DisciplineSwitch
            compact
            label={tool.name}
            isSelected={tool.allowed}
            onChange={(allowed) => toggle(tool.name, allowed)}
          />
          <p className="mt-1.5 line-clamp-2 text-xs text-ink-muted">
            {tool.readOnly ? "" : "可能会修改数据 · "}
            {tool.description || "服务没有提供说明"}
          </p>
        </li>
      ))}
    </ul>
  );
}

function CardActions(p: { connection: McpConnectionSummary; state: McpConnectionsState }) {
  const { connection, state } = p;
  const signInUrl = connection.status === "needs_auth" ? state.signInUrls[connection.id] : null;
  const busy = state.busyId === connection.id;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {signInUrl ? (
        <a
          href={signInUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "primary", size: "sm" })}
        >
          <span>登录 {connection.name}</span>
          <IconExternalLink size={14} stroke={1.5} />
        </a>
      ) : (
        <Button
          variant="outline"
          size="sm"
          loading={busy}
          onClick={() => void state.update({ id: connection.id, refresh: true })}
        >
          {busy ? null : <IconRefresh size={14} stroke={1.5} />}
          <span>{connection.status === "needs_auth" ? "重新登录" : "检查连接"}</span>
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        aria-label={`移除 ${connection.name}`}
        disabled={busy}
        onClick={() => void state.remove(connection.id)}
      >
        <IconTrash size={15} stroke={1.5} />
        <span>移除</span>
      </Button>
    </div>
  );
}

function ConnectionIdentity({ connection }: { connection: McpConnectionSummary }) {
  const status = describeStatus(connection);
  return (
    <div className="min-w-0">
      <p className="text-sm font-semibold text-ink-primary">{connection.name}</p>
      <p className="mt-1 flex items-center gap-2 text-xs text-ink-secondary">
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-pill", status.tone)} />
        <span>{status.text}</span>
      </p>
      <p className="mt-1 truncate text-xs text-ink-muted">{connection.url}</p>
    </div>
  );
}

export function McpConnectionCard(p: {
  connection: McpConnectionSummary;
  state: McpConnectionsState;
}) {
  const [open, setOpen] = useState(false);
  const { connection, state } = p;
  return (
    <li className="overflow-hidden rounded-panel border border-hairline bg-surface">
      <div className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-4">
          <ConnectionIdentity connection={connection} />
          <DisciplineSwitch
            compact
            label="启用"
            isSelected={connection.enabled}
            onChange={(enabled) => void state.update({ id: connection.id, enabled })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardActions {...p} />
          {connection.tools.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={open}
              onClick={() => setOpen((prev) => !prev)}
            >
              <span>工具权限</span>
              <IconChevronDown
                size={14}
                stroke={1.5}
                className={cn("transition-transform", open ? "rotate-180" : "")}
              />
            </Button>
          ) : null}
        </div>
      </div>
      {open ? <ToolPermissions connection={connection} state={state} /> : null}
    </li>
  );
}
