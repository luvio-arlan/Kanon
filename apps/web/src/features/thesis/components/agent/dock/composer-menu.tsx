"use client";

import { cn } from "@kanon/ui";
import { useLayoutEffect, useRef } from "react";
import type { ComposerOption } from "../../../lib/composer-options";

function useVisibleOption(index: number) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const field = list.current;
    const row = field?.children[index];
    if (!field || !row) return;
    const outer = field.getBoundingClientRect();
    const active = row.getBoundingClientRect();
    if (active.top < outer.top) field.scrollTop += active.top - outer.top;
    else if (active.bottom > outer.bottom) field.scrollTop += active.bottom - outer.bottom;
  }, [index]);
  return list;
}

export function ComposerMenu(p: {
  id: string;
  title: string;
  options: readonly ComposerOption[];
  activeIndex: number;
  onHover: (index: number) => void;
  onPick: (option: ComposerOption) => void;
}) {
  const list = useVisibleOption(p.activeIndex);
  return (
    <div className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-panel border border-hairline bg-surface-elevated p-1.5 shadow-dropdown">
      <p className="px-2.5 pb-1 pt-1.5 text-xs text-ink-muted">{p.title}</p>
      <div
        ref={list}
        id={p.id}
        role="listbox"
        aria-label={p.title}
        className="kanon-scroll-thin max-h-64 overflow-y-auto"
      >
        {p.options.map((option, index) => (
          <button
            key={option.id}
            id={`${p.id}-${index}`}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={index === p.activeIndex}
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={() => p.onHover(index)}
            onClick={() => p.onPick(option)}
            className={cn(
              "flex w-full cursor-pointer items-baseline justify-between gap-4 rounded-item px-2.5 py-2 text-left text-sm pointer-coarse:min-h-10",
              index === p.activeIndex ? "bg-muted text-ink-primary" : "text-ink-secondary",
            )}
          >
            <span className="min-w-0 truncate">{option.label}</span>
            <span className="max-w-[45%] shrink-0 truncate text-xs text-ink-muted">
              {option.hint}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
