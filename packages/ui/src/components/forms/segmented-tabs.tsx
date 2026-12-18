"use client";

import { motion } from "framer-motion";
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";
import { cn } from "../../lib/cn";
import { KANON_TAB_TRANSITION } from "../../lib/motion";

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export interface SegmentedTabsProps<T extends string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel?: string;
  className?: string;
}

function resolveTabKeyTarget(key: string, idx: number, count: number): number | null {
  if (key === "ArrowRight") return (idx + 1) % count;
  if (key === "ArrowLeft") return (idx - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

function SegmentedTabButton<T extends string>({
  item,
  active,
  layoutId,
  buttonRef,
  onSelect,
  onKeyDown,
}: {
  item: SegmentedTabItem<T>;
  active: boolean;
  layoutId: string;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      ref={buttonRef}
      role="tab"
      type="button"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "kanon-touch-target relative inline-flex h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-badge px-3.5 text-sm font-medium leading-none transition-[color,background-color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none focus:outline-none focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
        active
          ? "text-ink-primary"
          : "text-ink-secondary hover:bg-surface/45 hover:text-ink-primary",
      )}
    >
      {active ? (
        <motion.span
          layoutId={layoutId}
          transition={KANON_TAB_TRANSITION}
          style={{ borderRadius: 6 }}
          className="pointer-events-none absolute inset-0 rounded-badge border border-hairline bg-surface shadow-pill-active"
        />
      ) : null}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {item.icon}
        <span>{item.label}</span>
        {typeof item.count === "number" ? (
          <span className="font-mono text-xs text-ink-muted tabular-nums">{item.count}</span>
        ) : null}
      </span>
    </button>
  );
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  className,
}: SegmentedTabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const nextIdx = resolveTabKeyTarget(e.key, idx, items.length);
    if (nextIdx === null) return;
    e.preventDefault();
    const target = items[nextIdx];
    if (!target) return;
    onChange(target.id);
    tabRefs.current[nextIdx]?.focus();
  };
  const activeIdx = items.findIndex((item) => item.id === value);
  useEffect(() => {
    const tab = tabRefs.current[activeIdx];
    const list = tab?.parentElement;
    if (!tab || !list || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: Math.max(0, tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2) });
  }, [activeIdx]);
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-control border border-hairline bg-muted/80 p-1 shadow-input [scrollbar-width:none]",
        className,
      )}
    >
      {items.map((item, idx) => (
        <SegmentedTabButton
          key={item.id}
          item={item}
          active={item.id === value}
          layoutId={layoutId}
          buttonRef={(el) => {
            tabRefs.current[idx] = el;
          }}
          onSelect={() => onChange(item.id)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
        />
      ))}
    </div>
  );
}
