"use client";

import type { McpConnectionSummary } from "@kanon/core";
import { cn, Tooltip } from "@kanon/ui";
import { IconPlugConnected } from "@tabler/icons-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { apiListMcpConnections } from "@/features/ai-settings/public-mcp";
import { useHasOpened } from "@/shared/hooks/use-has-opened";

const AiSettingsModal = dynamic(
  () => import("@/features/ai-settings").then((m) => m.AiSettingsModal),
  { ssr: false },
);

function describeSources(usable: readonly McpConnectionSummary[]): string {
  return usable.length > 0
    ? `Agent 还会查询 ${usable.map((item) => item.name).join("、")}，点按管理`
    : "接入你自己的 Notion、FactSet 等 MCP 服务";
}

export function AgentSources() {
  const [connections, setConnections] = useState<readonly McpConnectionSummary[] | null>(null);
  const [open, setOpen] = useState(false);
  const mounted = useHasOpened(open);

  useEffect(() => {
    if (open) return;
    let active = true;
    void apiListMcpConnections().then((res) => {
      if (active) setConnections(res.ok ? res.data.connections : []);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const usable = (connections ?? []).filter((item) => item.enabled && item.status === "connected");
  const label = describeSources(usable);
  return (
    <>
      <Tooltip content={label}>
        <button
          type="button"
          aria-label={label}
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-badge px-2 text-xs transition-colors",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral",
            usable.length > 0
              ? "bg-voice-soft-4 font-medium text-voice-4"
              : "text-ink-muted hover:bg-muted hover:text-ink-primary",
          )}
        >
          <IconPlugConnected size={14} stroke={1.5} />
          <span className="hidden sm:inline">
            {usable.length > 0 ? `${usable.length} 个服务` : "接入服务"}
          </span>
        </button>
      </Tooltip>
      {mounted ? <AiSettingsModal open={open} initialTab="mcp" onOpenChange={setOpen} /> : null}
    </>
  );
}
