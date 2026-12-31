"use client";

import { RoomPart } from "@kanon/ui";
import dynamic from "next/dynamic";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { useHasOpened } from "@/shared/hooks/use-has-opened";
import type { useAgentSurface } from "../../hooks/use-agent-surface";
import type { AgentPanelProps } from "./dock/agent-panel-props";
import type { AgentDockProps } from "./dock/agent-surface";

let readyDock: ComponentType<AgentDockProps> | null = null;

export async function warmAgentDock() {
  readyDock ??= (await import("./dock/agent-surface")).AgentDock;
  return readyDock;
}

const PendingDock = dynamic(warmAgentDock, { ssr: false, loading: () => <AgentDockPlaceholder /> });

function AgentDock(props: AgentDockProps) {
  const [Dock] = useState(() => readyDock ?? PendingDock);
  return <Dock {...props} />;
}

const AgentSheet = dynamic(() => import("./dock/agent-surface").then((m) => m.AgentSheet), {
  ssr: false,
});

type AgentSurface = ReturnType<typeof useAgentSurface>;

function AgentDockPlaceholder() {
  return (
    <aside
      data-room-part="dock"
      aria-label="正在打开投研 Agent"
      className="flex w-[440px] shrink-0 flex-col gap-4 rounded-sheet bg-surface p-5 shadow-sheet"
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
    <RoomPart name="dock">
      <AgentDock {...panel} onExpand={() => surface.setExpanded(true)} onClose={surface.close} />
    </RoomPart>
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
