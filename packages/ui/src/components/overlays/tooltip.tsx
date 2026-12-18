"use client";

import { Tooltip as HeroTooltip } from "@heroui/react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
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

const CHAINED_EVENTS = [
  "onFocus",
  "onBlur",
  "onKeyDown",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerDown",
  "onMouseEnter",
  "onMouseLeave",
] as const;

function isNativeInteractive(node: ReactNode): node is ReactElement<Record<string, unknown>> {
  return isValidElement(node) && (node.type === "button" || node.type === "a");
}

function mergeInteractiveTrigger(
  child: ReactElement<Record<string, unknown>>,
  triggerProps: Record<string, unknown>,
) {
  const { children: _c, role: _r, tabIndex: _t, className: tCls, ...rest } = triggerProps;
  const childProps = child.props;
  const merged: Record<string, unknown> = {
    ...rest,
    ...childProps,
    className: cn(typeof tCls === "string" ? tCls : undefined, childProps.className as string),
  };
  for (const key of CHAINED_EVENTS) {
    const a = rest[key];
    const b = childProps[key];
    if (typeof a === "function" && typeof b === "function") {
      merged[key] = (...args: unknown[]) => {
        (a as (...x: unknown[]) => void)(...args);
        (b as (...x: unknown[]) => void)(...args);
      };
    }
  }
  return cloneElement(child, merged);
}

function renderPlainTrigger(triggerProps: Record<string, unknown>) {
  const { role: _r, ...spanProps } = triggerProps;
  return <span {...spanProps} />;
}

function isEmptyContent(content: ReactNode) {
  return content === null || content === undefined || content === "";
}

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
  if (isEmptyContent(content)) return children;
  const isGlass = variant === "glass";
  const interactiveChild = isNativeInteractive(children) ? children : null;
  return (
    <HeroTooltip
      delay={delay ?? (isGlass ? 90 : 180)}
      closeDelay={closeDelay ?? (isGlass ? 180 : 100)}
    >
      <HeroTooltip.Trigger<"span">
        render={(triggerProps) =>
          interactiveChild
            ? mergeInteractiveTrigger(interactiveChild, triggerProps as Record<string, unknown>)
            : renderPlainTrigger(triggerProps as Record<string, unknown>)
        }
        className={cn(
          interactiveChild ? undefined : inline ? "inline" : "inline-flex items-center",
          triggerClassName,
        )}
      >
        {interactiveChild ? null : children}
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
