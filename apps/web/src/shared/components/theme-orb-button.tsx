"use client";

import { Tooltip, useTheme } from "@kanon/ui";

export interface ThemeOrbButtonProps {
  className?: string;
}

export function ThemeOrbButton({ className = "" }: ThemeOrbButtonProps) {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = mounted && theme === "dark";

  const label = isDark ? "切换至浅色模式" : "切换至深色模式";

  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={(e) => toggleTheme({ x: e.clientX, y: e.clientY })}
        aria-label={label}
        className={`group inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-pill border border-hairline bg-surface/80 text-ink-secondary shadow-button transition-[background-color,border-color,color,box-shadow] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none hover:border-strong hover:bg-surface hover:text-ink-primary active:bg-muted/80 focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 ${className}`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`transition-transform duration-500 ease-[var(--ease-kanon)] motion-reduce:transition-none ${isDark ? "rotate-180 group-hover:rotate-0 motion-reduce:group-hover:rotate-180" : "rotate-0 group-hover:rotate-180 motion-reduce:group-hover:rotate-0"}`}
        >
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.35" />
          <path d="M8 2a6 6 0 0 1 0 12V2Z" fill="currentColor" />
        </svg>
      </button>
    </Tooltip>
  );
}
