import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export interface KbdProps extends HTMLAttributes<HTMLElement> {}

export function Kbd({ className, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-[20px] items-center justify-center whitespace-nowrap rounded-badge border border-strong/55 bg-surface px-1.5 py-0.5 font-figure text-xs font-medium leading-none tracking-normal text-ink-muted shadow-kbd tabular-nums",
        className,
      )}
      {...props}
    />
  );
}
