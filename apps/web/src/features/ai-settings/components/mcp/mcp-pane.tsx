"use client";

import { Button, SettingsSectionLabel } from "@kanon/ui";
import { useMcpConnections } from "../../lib/use-mcp-connections";
import { McpConnectForm } from "./mcp-connect-form";
import { McpConnectionCard } from "./mcp-connection-card";
import { McpTokensPane } from "./mcp-tokens-pane";

function ConnectedServices() {
  const state = useMcpConnections();
  return (
    <section className="space-y-4">
      <div>
        <SettingsSectionLabel className="pb-1">让 Agent 使用你的服务</SettingsSectionLabel>
        <p className="px-3 text-xs text-ink-secondary">
          Agent
          只会向这些服务发送简短的查询词，查到的内容标为第三方资料，不会当作财报。只读工具默认打开，其他工具由你逐个打开。
        </p>
      </div>
      {state.phase === "loading" ? <div className="kanon-shimmer h-24 rounded-panel" /> : null}
      {state.phase === "failed" ? (
        <div className="flex items-center justify-between gap-2 px-3 text-xs text-ink-muted">
          <span>已接入的服务读取失败</span>
          <Button variant="outline" size="xs" onClick={() => void state.reload()}>
            重试
          </Button>
        </div>
      ) : null}
      {state.connections.length > 0 ? (
        <ul className="space-y-2.5">
          {state.connections.map((connection) => (
            <McpConnectionCard key={connection.id} connection={connection} state={state} />
          ))}
        </ul>
      ) : null}
      <McpConnectForm state={state} />
    </section>
  );
}

export function McpPane() {
  return (
    <div className="space-y-10">
      <ConnectedServices />
      <McpTokensPane />
    </div>
  );
}
