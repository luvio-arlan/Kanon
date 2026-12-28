"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useEffect } from "react";
import { useHasOpened } from "@/shared/hooks/use-has-opened";
import type { useAgentSurface } from "../../hooks/use-agent-surface";
import type { AgentPanelProps } from "./dock/agent-panel-props";

const AgentDock = dynamic(() => import("./dock/agent-surface").then((m) => m.AgentDock), {
  ssr: false,
  loading: () => <AgentDockPlaceholder />,
});
const AgentSheet = dynamic(() => import("./dock/agent-surface").then((m) => m.AgentSheet), {
  ssr: false,
});

type AgentSurface = ReturnType<typeof useAgentSurface>;

function AgentDockPlaceholder() {
  return (
    <aside
      aria-label="正在打开投研 Agent"
      className="flex w-[400px] shrink-0 flex-col gap-4 rounded-sheet bg-surface p-5 shadow-sheet"
    >
      <div className="kanon-shimmer h-6 w-32 rounded-badge" />
      <div className="kanon-shimmer h-28 rounded-panel" />
      <div className="kanon-shimmer h-40 rounded-panel" />
    </aside>
  );
}

export function renderAgentDock(surface: AgentSurface, panel: AgentPanelProps): ReactNode {
  if (!surface.docked) return null;
  return (
    <AgentDock {...panel} onExpand={() => surface.setExpanded(true)} onClose={surface.close} />
  );
}

export function AgentSheetHost(p: {
  surface: AgentSurface;
  panel: AgentPanelProps;
  open: boolean;
  onOpened: () => Promise<void>;
}) {
  const { surface, open, onOpened } = p;
  const mounted = useHasOpened(surface.sheetOpen);
  useEffect(() => {
    if (open) void onOpened();
  }, [open, onOpened]);
  if (!mounted) return null;
  return (
    <AgentSheet
      {...p.panel}
      open={surface.sheetOpen}
      expanded={surface.expanded}
      onExpandedChange={surface.setExpanded}
      onClose={surface.close}
    />
  );
}
