"use client";

import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconSearch,
} from "@tabler/icons-react";
import { motion } from "framer-motion";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { KANON_TAB_TRANSITION } from "../../lib/motion";
import { Tooltip } from "../overlays/tooltip";
import { Kbd } from "../primitives/kbd";

export interface SidebarSectionProps {
  title: string;
  collapsed?: boolean;
  children: ReactNode;
  className?: string;
}

export function SidebarSection({
  title,
  collapsed = false,
  children,
  className,
}: SidebarSectionProps) {
  return (
    <div className={cn("space-y-1", className)}>
      {!collapsed ? (
        <div className="px-3 pb-1.5 pt-2 text-xs font-medium text-ink-muted">{title}</div>
      ) : (
        <div aria-hidden="true" className="mx-2 my-1.5 h-px bg-hairline" />
      )}
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export function SidebarTopRow(p: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  children: ReactNode;
}) {
  const Icon = p.collapsed ? IconLayoutSidebarLeftExpand : IconLayoutSidebarLeftCollapse;
  return (
    <div
      className={cn(
        "flex items-center pb-1 pt-5",
        p.collapsed ? "flex-col gap-2.5 px-2" : "h-14 justify-between pl-5 pr-3.5",
      )}
    >
      {p.children}
      <button
        type="button"
        onClick={p.onToggleCollapse}
        aria-label={p.collapsed ? "展开侧栏" : "收起侧栏"}
        className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-surface/70 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 lg:flex"
      >
        <Icon size={17} stroke={1.5} />
      </button>
    </div>
  );
}

export interface SidebarNavItemProps {
  label: string;
  code?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  trailing?: ReactNode;
  active?: boolean;
  collapsed?: boolean;
  layoutId?: string;
  onClick: () => void;
  className?: string;
}

const ACTIVE_BACKDROP_CLS =
  "pointer-events-none absolute inset-0 rounded-control bg-surface shadow-pill-active";

function ActiveBackdrop({ layoutId }: { layoutId?: string }) {
  if (!layoutId) return <span className={ACTIVE_BACKDROP_CLS} />;
  return (
    <motion.span
      layoutId={`${layoutId}-bg`}
      transition={KANON_TAB_TRANSITION}
      className={ACTIVE_BACKDROP_CLS}
    />
  );
}

function NavBadgeSlot({ badge, active }: { badge: ReactNode; active: boolean }) {
  return (
    <span
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-badge px-1.5 py-0.5 font-figure text-xs tabular-nums",
        active ? "text-ink-primary font-medium" : "text-ink-muted",
      )}
    >
      {badge}
    </span>
  );
}

function NavLeadingContent(p: {
  icon?: ReactNode;
  code?: string;
  label: string;
  active: boolean;
  collapsed: boolean;
}) {
  return (
    <span className="relative z-10 flex min-w-0 items-center gap-3">
      {p.icon ? (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center transition-colors",
            p.active ? "text-voice" : "text-ink-muted group-hover:text-ink-primary",
          )}
        >
          {p.icon}
        </span>
      ) : null}
      {p.code ? (
        <span
          className={cn(
            "shrink-0 font-figure text-xs tabular-nums",
            p.active ? "font-semibold text-ink-primary" : "text-ink-muted",
          )}
        >
          {p.code}
        </span>
      ) : null}
      {!p.collapsed ? (
        <span className={cn("truncate text-sm", p.active ? "font-semibold" : "font-medium")}>
          {p.label}
        </span>
      ) : null}
    </span>
  );
}

export function SidebarNavItem({
  label,
  code,
  icon,
  badge,
  trailing,
  active = false,
  collapsed = false,
  layoutId,
  onClick,
  className,
}: SidebarNavItemProps) {
  return (
    <Tooltip content={collapsed ? label : undefined}>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          "group relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-control text-left transition-[background-color,color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none",
          "focus:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
          collapsed ? "h-10 justify-center px-0" : "h-9 px-3",
          active
            ? "text-ink-primary"
            : "text-ink-secondary hover:bg-surface/60 hover:text-ink-primary",
          className,
        )}
      >
        {active ? <ActiveBackdrop layoutId={layoutId} /> : null}
        <NavLeadingContent
          icon={icon}
          code={code}
          label={label}
          active={active}
          collapsed={collapsed}
        />
        {!collapsed && trailing ? <span className="relative z-10 shrink-0">{trailing}</span> : null}
        {!collapsed && badge !== undefined ? <NavBadgeSlot badge={badge} active={active} /> : null}
      </button>
    </Tooltip>
  );
}

export function SidebarSearchTrigger({
  collapsed = false,
  placeholder = "快速检索",
  shortcut = "⌘K",
  onClick,
}: {
  collapsed?: boolean;
  placeholder?: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <Tooltip content={collapsed ? `${placeholder} (${shortcut})` : undefined}>
      <button
        type="button"
        onClick={onClick}
        aria-label={placeholder}
        className={cn(
          "flex h-10 w-full cursor-pointer items-center rounded-control border border-hairline bg-surface/60 text-sm text-ink-secondary transition-[background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none hover:border-strong hover:bg-surface hover:text-ink-primary focus:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70",
          collapsed ? "justify-center px-0" : "justify-between px-2.5",
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <IconSearch size={16} stroke={1.5} className="shrink-0 text-ink-muted" />
          {!collapsed ? <span className="truncate">{placeholder}</span> : null}
        </span>
        {!collapsed ? <Kbd>{shortcut}</Kbd> : null}
      </button>
    </Tooltip>
  );
}

export function SidebarIconButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-[background-color,color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none pointer-coarse:h-10 pointer-coarse:w-10 hover:bg-surface/70 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70"
      >
        {icon}
      </button>
    </Tooltip>
  );
}
