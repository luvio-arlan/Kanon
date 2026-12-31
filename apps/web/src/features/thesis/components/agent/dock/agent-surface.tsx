"use client";

import { AgentStaves, Sheet, SidebarIconButton } from "@kanon/ui";
import { IconArrowsMaximize, IconX } from "@tabler/icons-react";
import { type KeyboardEvent, useEffect } from "react";
import { AgentPanelBody, AgentPanelComposer } from "./agent-panel";
import type { AgentPanelProps } from "./agent-panel-props";

function RunningTicker({ ticker, running }: { ticker: string; running: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
      {running ? (
        <span
          aria-hidden="true"
          className="kanon-session-dot h-1.5 w-1.5 rounded-pill bg-accent-coral"
        />
      ) : null}
      {ticker}
    </span>
  );
}

export interface AgentDockProps extends AgentPanelProps {
  onExpand: () => void;
  onClose: () => void;
}

export function AgentDock({ onExpand, onClose, ...panel }: AgentDockProps) {
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.stopPropagation();
    onClose();
  };
  return (
    <aside
      aria-label={`投研 Agent · ${panel.companyName}`}
      data-room-part="dock"
      data-agent-dock=""
      onKeyDown={closeOnEscape}
      className="no-print flex w-[440px] shrink-0 flex-col overflow-hidden rounded-sheet bg-surface shadow-sheet"
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-hairline pl-5 pr-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <AgentStaves size={20} sounding={panel.running || panel.ask.asking} />
          <h2 className="text-base font-semibold text-ink-primary">投研 Agent</h2>
          <RunningTicker ticker={panel.ticker} running={panel.running} />
        </div>
        <div className="flex items-center">
          <SidebarIconButton
            label="全屏展开"
            icon={<IconArrowsMaximize size={15} stroke={1.5} />}
            onClick={onExpand}
          />
          <SidebarIconButton
            label="关闭 Agent (⌘J)"
            icon={<IconX size={16} stroke={1.5} />}
            onClick={onClose}
          />
        </div>
      </header>
      <div className="@container kanon-scroll-thin relative min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <AgentPanelBody {...panel} />
      </div>
      <div className="shrink-0 px-4 pb-4 pt-2">
        <AgentPanelComposer {...panel} />
      </div>
    </aside>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("input,textarea,select"));
}

function useFullscreenKey(open: boolean, onToggle: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "f" || isTyping(event.target)) return;
      event.preventDefault();
      onToggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onToggle]);
}

interface AgentSheetProps extends AgentPanelProps {
  open: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onClose: () => void;
}

export function AgentSheet(props: AgentSheetProps) {
  const { open, expanded, onExpandedChange, onClose, ...panel } = props;
  useFullscreenKey(open, () => onExpandedChange(!expanded));
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`投研 Agent · ${panel.companyName}`}
      headerMeta={<RunningTicker ticker={panel.ticker} running={panel.running} />}
      size="lg"
      expandable
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      footer={
        <div className={expanded ? "mx-auto max-w-[1040px]" : undefined}>
          <AgentPanelComposer {...panel} />
        </div>
      }
    >
      <div className={expanded ? "mx-auto max-w-[1240px]" : undefined}>
        <AgentPanelBody {...panel} />
      </div>
    </Sheet>
  );
}
