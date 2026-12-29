"use client";

import { cn, RoomPart, WORKBENCH_SHEET, WorkbenchRoom, WorkbenchStage } from "@kanon/ui";
import type { ReactNode } from "react";

const LAB_VOICE = 4;

export function LabRoom(p: { busy?: boolean; sidebar: ReactNode; children: ReactNode }) {
  return (
    <WorkbenchRoom
      voice={LAB_VOICE}
      settled={!p.busy}
      nav="open"
      className="flex-col overflow-y-auto text-ink-primary lg:flex-row lg:overflow-hidden"
    >
      <RoomPart name="sidebar">{p.sidebar}</RoomPart>
      <div className="flex min-w-0 shrink-0 flex-col lg:min-h-0 lg:flex-1 lg:shrink">
        <WorkbenchStage bare={false}>
          <RoomPart name="sheet">
            <main
              aria-busy={p.busy || undefined}
              className={cn(WORKBENCH_SHEET, "kanon-scroll-thin lg:overflow-y-auto")}
            >
              {p.children}
            </main>
          </RoomPart>
        </WorkbenchStage>
      </div>
    </WorkbenchRoom>
  );
}
