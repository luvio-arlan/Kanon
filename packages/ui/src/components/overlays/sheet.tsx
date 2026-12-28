"use client";

import { Modal } from "@heroui/react";
import { IconArrowsMaximize, IconArrowsMinimize, IconX } from "@tabler/icons-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "../../lib/cn";
import { ScrollFade, useScrollFade } from "./scroll-fade";
import { Tooltip } from "./tooltip";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  headerMeta?: ReactNode;
  size?: "md" | "lg";
  expandable?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  footer?: ReactNode;
  children: ReactNode;
}

const ICON_BTN_CLS =
  "flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-hairline bg-surface text-ink-secondary shadow-button transition-[background-color,border-color,color,box-shadow] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:bg-muted/60 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70";

function SheetHeaderActions(p: {
  expandable: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {p.expandable ? (
        <Tooltip content={p.isExpanded ? "还原抽屉视图" : "全屏阅读模式"}>
          <button
            type="button"
            onClick={p.onToggleExpand}
            aria-label={p.isExpanded ? "还原视图" : "全屏展开"}
            aria-pressed={p.isExpanded}
            className={ICON_BTN_CLS}
          >
            {p.isExpanded ? (
              <IconArrowsMinimize size={15} stroke={1.5} />
            ) : (
              <IconArrowsMaximize size={15} stroke={1.5} />
            )}
          </button>
        </Tooltip>
      ) : null}
      <button type="button" onClick={p.onClose} aria-label="关闭抽屉" className={ICON_BTN_CLS}>
        <IconX size={15} stroke={1.5} />
      </button>
    </div>
  );
}

function SheetHeader(p: {
  title: string;
  descriptionId: string;
  subtitle?: string;
  icon?: ReactNode;
  headerMeta?: ReactNode;
  expandable: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3.5 border-b border-hairline px-6 py-4">
      {p.icon}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <Modal.Heading className="text-lg font-semibold tracking-[-0.02em] text-ink-primary">
            {p.title}
          </Modal.Heading>
          {p.headerMeta}
        </div>
        {p.subtitle ? (
          <p id={p.descriptionId} className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {p.subtitle}
          </p>
        ) : null}
      </div>
      <SheetHeaderActions
        expandable={p.expandable}
        isExpanded={p.isExpanded}
        onToggleExpand={p.onToggleExpand}
        onClose={p.onClose}
      />
    </div>
  );
}

function resolveSheetWidth(isExpanded: boolean, size: "md" | "lg"): string {
  if (isExpanded) return "w-full";
  return size === "lg" ? "w-[min(94vw,780px)]" : "w-[min(92vw,560px)]";
}

function SheetBodyArea({
  fade,
  isExpanded,
  footer,
  children,
}: {
  fade: ReturnType<typeof useScrollFade>;
  isExpanded: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div
          onScroll={fade.onScroll}
          className={cn(
            "kanon-scroll-thin h-full overflow-y-auto",
            isExpanded ? "px-6 py-6 sm:px-10 sm:py-7" : "px-6 py-5",
          )}
        >
          <div className="@container">{children}</div>
        </div>
        <ScrollFade progress={fade.progress} surfaceClassName="from-surface-elevated" />
      </div>
      {footer ? (
        <div className="shrink-0 border-t border-hairline bg-surface-elevated px-6 py-3.5">
          {footer}
        </div>
      ) : null}
    </>
  );
}

export function Sheet(props: SheetProps) {
  const { open, onOpenChange, size = "md", expandable = false, expanded, onExpandedChange } = props;
  const descriptionId = useId();
  const fade = useScrollFade();
  const [innerExpanded, setInnerExpanded] = useState(false);
  const isExpanded = expandable && (expanded ?? innerExpanded);
  const handleToggleExpand = () => {
    const next = !isExpanded;
    setInnerExpanded(next);
    onExpandedChange?.(next);
  };
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      fade.reset();
      if (expanded === undefined) setInnerExpanded(false);
    }
    onOpenChange(next);
  };

  return (
    <Modal.Backdrop isOpen={open} onOpenChange={handleOpenChange} className="kanon-backdrop">
      <Modal.Container className="kanon-sheet-container h-dvh w-full max-w-none items-end justify-center p-2 sm:w-full sm:p-3">
        <Modal.Dialog
          aria-describedby={props.subtitle ? descriptionId : undefined}
          className={cn(
            "kanon-dialog-panel flex h-full max-w-none flex-col overflow-hidden rounded-card border border-strong bg-surface-elevated p-0 shadow-overlay focus:outline-none",
            "transition-[width] duration-300 ease-[var(--ease-overlay)] motion-reduce:transition-none",
            resolveSheetWidth(isExpanded, size),
          )}
        >
          <SheetHeader
            title={props.title}
            descriptionId={descriptionId}
            subtitle={props.subtitle}
            icon={props.icon}
            headerMeta={props.headerMeta}
            expandable={expandable}
            isExpanded={isExpanded}
            onToggleExpand={handleToggleExpand}
            onClose={() => onOpenChange(false)}
          />
          <SheetBodyArea fade={fade} isExpanded={isExpanded} footer={props.footer}>
            {props.children}
          </SheetBodyArea>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
