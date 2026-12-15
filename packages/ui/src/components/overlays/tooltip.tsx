"use client";

import { Tooltip as HeroTooltip } from "@heroui/react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  variant?: "solid" | "glass";
  placement?: "top" | "bottom" | "left" | "right";
  inline?: boolean;
  delay?: number;
  closeDelay?: number;
  offset?: number;
  className?: string;
  triggerClassName?: string;
}

const CONTENT_STYLES = {
  solid:
    "kanon-tooltip z-50 max-w-xs break-normal rounded-item border border-hairline bg-ink-primary px-2.5 py-1.5 text-xs leading-snug text-ink-inverse shadow-dropdown",
  glass:
    "kanon-tooltip kanon-glass-card z-50 max-w-sm break-normal rounded-panel p-0 text-xs leading-relaxed text-ink-primary",
} as const;

export function Tooltip({
  content,
  children,
  variant = "solid",
  placement = "top",
  inline = false,
  delay,
  closeDelay,
  offset,
  className,
  triggerClassName,
}: TooltipProps) {
  const isGlass = variant === "glass";
  return (
    <HeroTooltip
      delay={delay ?? (isGlass ? 90 : 180)}
      closeDelay={closeDelay ?? (isGlass ? 180 : 100)}
    >
      <HeroTooltip.Trigger<"span">
        render={(triggerProps) => <span {...triggerProps} />}
        className={cn(inline ? "inline" : "inline-flex items-center", triggerClassName)}
      >
        {children}
      </HeroTooltip.Trigger>
      <HeroTooltip.Content
        placement={placement}
        offset={offset ?? (isGlass ? 10 : 8)}
        className={cn(CONTENT_STYLES[variant], className)}
      >
        {content}
      </HeroTooltip.Content>
    </HeroTooltip>
  );
}
