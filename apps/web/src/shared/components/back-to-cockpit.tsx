"use client";

import { KanonMark, Tooltip } from "@kanon/ui";
import { IconChevronLeft } from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { resolveCockpitHref } from "@/shared/lib/cockpit-return";

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

export function BackToCockpit(p: { collapsed?: boolean; onBeforeLeave?: () => Promise<void> }) {
  const router = useRouter();
  const handleHomeClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    const href = resolveCockpitHref();
    const leave = p.onBeforeLeave ? p.onBeforeLeave() : Promise.resolve();
    void leave.finally(() => router.push(href));
  };
  return (
    <Tooltip content="返回研究工作台">
      <Link
        href="/"
        onClick={handleHomeClick}
        aria-label="返回研究工作台"
        className="kanon-hit-area group inline-flex items-center gap-2.5 text-sm font-medium text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
      >
        <KanonMark size={24} accent />
        {p.collapsed ? null : (
          <span className="inline-flex items-center gap-1">
            <IconChevronLeft
              size={15}
              stroke={1.5}
              className="transition-transform duration-150 ease-[var(--ease-kanon)] group-hover:-translate-x-0.5"
            />
            研究总览
          </span>
        )}
      </Link>
    </Tooltip>
  );
}
