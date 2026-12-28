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
  ariaLabel: string;
  selectionOnly?: boolean;
  className?: string;
}

function resolveTabKeyTarget(key: string, idx: number, count: number): number | null {
  if (key === "ArrowRight") return (idx + 1) % count;
  if (key === "ArrowLeft") return (idx - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

interface TabButtonProps<T extends string> {
  item: SegmentedTabItem<T>;
  active: boolean;
  layoutId: string;
  selectionOnly: boolean;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

function SegmentedTabButton<T extends string>({
  item,
  active,
  layoutId,
  selectionOnly,
  buttonRef,
  onSelect,
  onKeyDown,
}: TabButtonProps<T>) {
  return (
    <button
      ref={buttonRef}
      {...(selectionOnly
        ? { role: "radio", "aria-checked": active }
        : { role: "tab", "aria-controls": panelId(layoutId), "aria-selected": active })}
      id={tabId(layoutId, item.id)}
      type="button"
      tabIndex={active ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "relative inline-flex h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-badge px-3.5 text-sm font-medium leading-none transition-[color,background-color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none focus:outline-none focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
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
          className="pointer-events-none absolute inset-0 rounded-badge border border-hairline bg-surface shadow-pill-active dark:bg-titanium"
        />
      ) : null}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {item.icon}
        <span>{item.label}</span>
        {typeof item.count === "number" ? (
          <span className="font-figure text-xs text-ink-muted tabular-nums">{item.count}</span>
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
  selectionOnly = false,
  className,
}: SegmentedTabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const key = selectionOnly
      ? { ArrowUp: "ArrowLeft", ArrowDown: "ArrowRight" }[e.key]
      : undefined;
    const nextIdx = resolveTabKeyTarget(key ?? e.key, idx, items.length);
    if (nextIdx === null) return;
    e.preventDefault();
    const target = items[nextIdx];
    if (!target) return;
    onChange(target.id);
    tabRefs.current[nextIdx]?.focus();
  };
  const activeIdx = items.findIndex((item) => item.id === value);
  useRevealTab(tabRefs, activeIdx);
  return (
    <div
      {...{ role: selectionOnly ? "radiogroup" : "tablist", "aria-label": ariaLabel }}
      className={cn(
        "relative inline-flex kanon-scroll-x max-w-full items-center gap-0.5 overflow-x-auto rounded-control border border-hairline bg-muted/80 p-1 shadow-input [scrollbar-width:none]",
        className,
      )}
    >
      {items.map((item, idx) => (
        <SegmentedTabButton
          key={item.id}
          selectionOnly={selectionOnly}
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
function tabId(layout: string, value: string) {
  return `${encodeURIComponent(layout)}-tab-${encodeURIComponent(value)}`;
}
function panelId(layout: string) {
  return `${encodeURIComponent(layout)}-panel`;
}
export function segmentedPanelProps(layout: string, value: string) {
  return {
    role: "tabpanel",
    id: panelId(layout),
    "aria-labelledby": tabId(layout, value),
    tabIndex: 0,
  };
}

function useRevealTab(
  tabRefs: React.RefObject<Array<HTMLButtonElement | null>>,
  activeIdx: number,
) {
  useEffect(() => {
    const tab = tabRefs.current[activeIdx];
    const list = tab?.parentElement;
    if (!tab || !list || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: Math.max(0, tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2) });
  }, [activeIdx, tabRefs]);
}
