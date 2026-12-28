"use client";

import { IconMenu2, IconX } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode, RefObject } from "react";
import { useCallback, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { KANON_DRAWER_SPRING, KANON_TRANSITION_FAST } from "../../lib/motion";
import { KanonMark } from "../primitives/kanon-mark";
import { useMobileDrawerA11y } from "./use-mobile-drawer-a11y";
import { usePersistedCollapse } from "./use-workbench-collapse";

export interface WorkbenchShellProps {
  sidebar: (ctx: {
    collapsed: boolean;
    isMobile: boolean;
    onToggleCollapse: () => void;
    closeMobile: () => void;
  }) => ReactNode;
  mobileTitle?: ReactNode;
  mobileActions?: ReactNode;
  hideSidebar?: boolean;
  aside?: ReactNode;
  voice?: number;
  children: ReactNode;
  className?: string;
}

function MobileTopBar(p: {
  title?: ReactNode;
  actions?: ReactNode;
  menuBtnRef: RefObject<HTMLButtonElement | null>;
  onOpenNav: () => void;
}) {
  return (
    <div className="no-print kanon-topbar-glass sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-hairline px-4 lg:hidden">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          ref={p.menuBtnRef}
          type="button"
          onClick={p.onOpenNav}
          aria-label="打开工作台侧栏"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-control border border-hairline bg-surface text-ink-primary shadow-button"
        >
          <IconMenu2 size={18} stroke={1.5} />
        </button>
        {p.title ?? (
          <span className="inline-flex items-center gap-2">
            <KanonMark size={18} accent />
            <span className="text-sm font-semibold tracking-[0.22em] text-ink-primary">KANON</span>
          </span>
        )}
      </div>
      {p.actions ? <div className="flex shrink-0 items-center gap-2">{p.actions}</div> : null}
    </div>
  );
}

function MobileDrawerPanel(p: {
  onClose: () => void;
  content: ReactNode;
  reduced: boolean;
  closeBtnRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <motion.div
      initial={p.reduced ? false : { x: -296, opacity: 0.6 }}
      animate={{ x: 0, opacity: 1 }}
      exit={p.reduced ? undefined : { x: -296, opacity: 0 }}
      transition={p.reduced ? { duration: 0 } : KANON_DRAWER_SPRING}
      className="relative z-10 flex h-full w-[312px] max-w-[88vw] p-3"
    >
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-card border border-strong bg-sidebar shadow-overlay">
        <button
          ref={p.closeBtnRef}
          type="button"
          aria-label="关闭侧栏"
          onClick={p.onClose}
          className="absolute right-3 top-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-muted hover:text-ink-primary"
        >
          <IconX size={16} stroke={1.5} />
        </button>
        {p.content}
      </div>
    </motion.div>
  );
}

function MobileSidebarDrawer(p: {
  open: boolean;
  onClose: () => void;
  content: ReactNode;
  closeBtnRef: RefObject<HTMLButtonElement | null>;
}) {
  const reduced = useReducedMotion() ?? false;
  return (
    <AnimatePresence>
      {p.open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="导航侧栏"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <motion.button
            type="button"
            aria-label="关闭侧栏"
            onClick={p.onClose}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={reduced ? { duration: 0 } : KANON_TRANSITION_FAST}
            className="kanon-backdrop absolute inset-0 cursor-pointer"
          />
          <MobileDrawerPanel {...p} reduced={reduced} />
        </div>
      ) : null}
    </AnimatePresence>
  );
}

function DesktopSidebarFrame({ collapsed, content }: { collapsed: boolean; content: ReactNode }) {
  return (
    <aside
      className={cn(
        "no-print hidden h-full shrink-0 transition-[width] duration-200 ease-[var(--ease-kanon)] motion-reduce:transition-none lg:flex",
        collapsed ? "w-[68px]" : "w-[272px]",
      )}
    >
      <div className="flex h-full w-full flex-col overflow-hidden">{content}</div>
    </aside>
  );
}

function useWorkbenchMobile() {
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useMobileDrawerA11y({ open, onClose: close, contentRef, menuBtnRef, closeBtnRef });
  return { open, setOpen, close, contentRef, menuBtnRef, closeBtnRef };
}

export function WorkbenchShell(p: WorkbenchShellProps) {
  const { collapsed, toggleCollapse } = usePersistedCollapse();
  const m = useWorkbenchMobile();
  const hide = p.hideSidebar ?? false;
  const ctx = {
    collapsed,
    isMobile: false,
    onToggleCollapse: toggleCollapse,
    closeMobile: m.close,
  };
  const mobileBar = m.open ? p.sidebar({ ...ctx, collapsed: false, isMobile: true }) : null;

  return (
    <div
      data-voice={p.voice ?? 3}
      className={cn(
        "kanon-workbench kanon-room flex h-dvh w-full overflow-hidden bg-canvas",
        p.className,
      )}
    >
      {!hide ? <DesktopSidebarFrame collapsed={collapsed} content={p.sidebar(ctx)} /> : null}
      {!hide ? (
        <MobileSidebarDrawer
          open={m.open}
          onClose={m.close}
          content={mobileBar}
          closeBtnRef={m.closeBtnRef}
        />
      ) : null}
      <div ref={m.contentRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!hide ? (
          <MobileTopBar
            title={p.mobileTitle}
            actions={p.mobileActions}
            menuBtnRef={m.menuBtnRef}
            onOpenNav={() => m.setOpen(true)}
          />
        ) : null}
        <div className={cn("flex min-h-0 flex-1 lg:gap-3 lg:p-3", !hide && "lg:pl-0")}>
          <main className="@container kanon-scroll-thin relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-surface lg:rounded-sheet lg:shadow-sheet">
            {p.children}
          </main>
          {p.aside}
        </div>
      </div>
    </div>
  );
}
