"use client";

import { type ReactNode, useRef } from "react";
import { cn } from "../../lib/cn";
import { RoomPart } from "../../lib/room-motion";
import { resolveRoomVoice, useRoomVoice } from "./use-room-voice";
import { usePersistedCollapse } from "./use-workbench-collapse";

export const WORKBENCH_SHEET =
  "@container relative min-h-0 min-w-0 flex-1 bg-surface lg:rounded-sheet lg:shadow-sheet";

export const WORKBENCH_SCROLL_SHEET = `${WORKBENCH_SHEET} kanon-scroll-thin overflow-y-auto overflow-x-hidden lg:[scrollbar-gutter:stable]`;

export function WorkbenchRoom(p: {
  voice?: number;
  settled?: boolean;
  nav: "open" | "collapsed" | "hidden";
  className?: string;
  children: ReactNode;
}) {
  const roomRef = useRef<HTMLDivElement>(null);
  const voice = resolveRoomVoice(p.voice);
  useRoomVoice(roomRef, voice, p.settled ?? true);
  return (
    <div
      ref={roomRef}
      data-voice={voice}
      data-nav={p.nav}
      className={cn(
        "kanon-workbench kanon-room group/workbench flex h-dvh w-full overflow-hidden bg-canvas",
        p.className,
      )}
    >
      {p.children}
    </div>
  );
}

export function WorkbenchSidebarFrame(p: { collapsed: boolean; children: ReactNode }) {
  return (
    <RoomPart name="sidebar">
      <aside
        data-room-part="sidebar"
        className={cn(
          "no-print hidden h-full shrink-0 lg:flex",
          p.collapsed ? "w-[68px]" : "w-[272px]",
        )}
      >
        <div className="flex h-full w-full flex-col overflow-hidden">{p.children}</div>
      </aside>
    </RoomPart>
  );
}

export function WorkbenchStage(p: { bare: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex min-h-0 flex-1 lg:gap-3 lg:p-3", !p.bare && "lg:pl-0")}>
      {p.children}
    </div>
  );
}

function SidebarSkeleton({ rows, collapsed }: { rows: number; collapsed: boolean }) {
  return (
    <div aria-hidden="true" className="flex h-full flex-col gap-4 px-3 pb-3 pt-5">
      <div className="flex h-8 items-center px-1">
        <div className={cn("kanon-shimmer h-6 rounded-badge", collapsed ? "w-6" : "w-28")} />
      </div>
      <div className="kanon-shimmer h-10 w-full rounded-control" />
      <div className="space-y-2 pt-3">
        {Array.from({ length: rows }, (_, i) => `row-${i}`).map((key) => (
          <div key={key} className="kanon-shimmer h-8 w-full rounded-control" />
        ))}
      </div>
      <div className="kanon-shimmer mt-auto h-9 w-full rounded-control" />
    </div>
  );
}

export function WorkbenchSkeleton(p: { navRows: number; children: ReactNode }) {
  const { collapsed } = usePersistedCollapse();
  return (
    <WorkbenchRoom settled={false} nav={collapsed ? "collapsed" : "open"}>
      <WorkbenchSidebarFrame collapsed={collapsed}>
        <SidebarSkeleton rows={p.navRows} collapsed={collapsed} />
      </WorkbenchSidebarFrame>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="kanon-topbar-glass h-14 shrink-0 border-b border-hairline lg:hidden" />
        <WorkbenchStage bare={false}>
          <RoomPart name="sheet">
            <main aria-busy="true" className={cn(WORKBENCH_SHEET, "overflow-hidden")}>
              {p.children}
            </main>
          </RoomPart>
        </WorkbenchStage>
      </div>
    </WorkbenchRoom>
  );
}
