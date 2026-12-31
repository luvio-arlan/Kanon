"use client";

import { Modal } from "@heroui/react";
import { IconCornerDownLeft, IconSearch } from "@tabler/icons-react";
import { Command } from "cmdk";
import type { ReactNode } from "react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { usePressOrigin } from "../../lib/press-origin";
import { useOpenFocus } from "../../lib/use-open-focus";
import { Kbd } from "../primitives/kbd";
import type { CommandEmptyAction } from "./command-menu-parts";
import {
  CommandEmptyState,
  CommandFooterBar,
  commandFilter,
  ScopeSwitcher,
} from "./command-menu-parts";

export interface CommandActionItem {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  keywords?: string[];
  icon?: ReactNode;
  onSelect: () => void;
}

export interface CommandActionGroup {
  heading: string;
  items: CommandActionItem[];
  secondary?: boolean;
}

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: CommandActionGroup[];
  onChosen?: (id: string) => void;
  placeholder?: string;
  emptyAction?: CommandEmptyAction;
  onHelp?: () => void;
}

function CommandRow({
  item,
  onRun,
}: {
  item: CommandActionItem;
  onRun: (action: CommandActionItem) => void;
}) {
  return (
    <Command.Item
      value={[item.label, item.description ?? "", ...(item.keywords ?? [])].join(" ")}
      onSelect={() => onRun(item)}
      className={cn(
        "group flex h-10 cursor-pointer items-center justify-between gap-3 rounded-item px-2.5",
        "text-sm text-ink-primary outline-none transition-[background-color,box-shadow,color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none",
        "data-[selected=true]:bg-muted/90 data-[selected=true]:text-ink-primary",
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2.5">
        {item.icon ? (
          <span className="shrink-0 text-ink-muted transition-colors group-data-[selected=true]:text-ink-primary">
            {item.icon}
          </span>
        ) : null}
        <span className="truncate font-medium text-ink-primary">{item.label}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {item.description ? (
          <span className="hidden max-w-[180px] truncate text-xs text-ink-muted sm:inline">
            {item.description}
          </span>
        ) : null}
        {item.shortcut ? (
          <Kbd>{item.shortcut}</Kbd>
        ) : (
          <IconCornerDownLeft
            size={14}
            stroke={1.5}
            className="text-ink-muted opacity-0 -translate-x-1 transition-[opacity,transform] duration-150 group-data-[selected=true]:translate-x-0 group-data-[selected=true]:opacity-100"
          />
        )}
      </span>
    </Command.Item>
  );
}

function CommandSearchBar(p: {
  query: string;
  placeholder: string;
  hasSecondary: boolean;
  scope: "main" | "glossary";
  onQuery: (next: string) => void;
  onScope: (next: "main" | "glossary") => void;
}) {
  const inputRef = useOpenFocus<HTMLInputElement>();
  return (
    <div className="flex h-12 items-center gap-2.5 border-b border-hairline px-4">
      <IconSearch size={16} stroke={1.5} className="shrink-0 text-ink-muted" />
      <Command.Input
        ref={inputRef}
        autoFocus
        aria-label="快捷检索"
        value={p.query}
        onValueChange={p.onQuery}
        placeholder={p.placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
      />
      {p.hasSecondary ? <ScopeSwitcher scope={p.scope} onScope={p.onScope} /> : null}
      <Kbd>ESC</Kbd>
    </div>
  );
}

function isGroupVisible(group: CommandActionGroup, query: string, scope: "main" | "glossary") {
  if (group.items.length === 0) return false;
  if (query.trim()) return true;
  return scope === "glossary" ? Boolean(group.secondary) : !group.secondary;
}

interface CommandPaletteBodyProps {
  groups: CommandActionGroup[];
  placeholder: string;
  emptyAction?: CommandEmptyAction;
  onHelp?: () => void;
  onRun: (item: CommandActionItem) => void;
}

function CommandPaletteBody({
  groups,
  placeholder,
  emptyAction,
  onRun,
  onHelp,
}: CommandPaletteBodyProps) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"main" | "glossary">("main");
  const hasSecondary = groups.some((g) => g.secondary && g.items.length > 0);
  const visibleGroups = groups.filter((g) => isGroupVisible(g, query, scope));

  return (
    <Command
      label="快捷检索"
      filter={commandFilter}
      className="flex w-full flex-col bg-surface-elevated"
    >
      <CommandSearchBar
        query={query}
        placeholder={placeholder}
        hasSecondary={hasSecondary}
        scope={scope}
        onQuery={setQuery}
        onScope={setScope}
      />
      <Command.List className="kanon-scroll-thin max-h-[380px] overflow-y-auto p-2">
        <CommandEmptyState action={emptyAction} />
        {visibleGroups.map((group) => (
          <Command.Group
            key={group.heading}
            heading={group.heading}
            className="mb-1 last:mb-0 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-muted"
          >
            {group.items.map((item) => (
              <CommandRow key={item.id} item={item} onRun={onRun} />
            ))}
          </Command.Group>
        ))}
      </Command.List>
      <CommandFooterBar onHelp={onHelp} />
    </Command>
  );
}

export function CommandMenu({
  open,
  onOpenChange,
  groups,
  placeholder = "搜索标的、术语或快捷操作...",
  emptyAction,
  onChosen,
  onHelp,
}: CommandMenuProps) {
  const origin = usePressOrigin(open);
  function handleRun(item: CommandActionItem) {
    onOpenChange(false);
    onChosen?.(item.id);
    item.onSelect();
  }

  return (
    <Modal.Backdrop
      isOpen={open}
      onOpenChange={onOpenChange}
      style={origin}
      className="kanon-backdrop"
    >
      <Modal.Container placement="top" size="lg" className="kanon-dialog-container pt-[12vh]">
        <Modal.Dialog
          aria-label="快捷检索"
          className="kanon-dialog-panel w-[min(92vw,560px)] max-w-[min(92vw,560px)] overflow-clip rounded-card border border-strong bg-surface p-0 shadow-overlay focus:outline-none"
        >
          <CommandPaletteBody
            groups={groups}
            placeholder={placeholder}
            emptyAction={
              emptyAction && {
                label: emptyAction.label,
                onSelect: () => {
                  onOpenChange(false);
                  emptyAction.onSelect();
                },
              }
            }
            onRun={handleRun}
            onHelp={onHelp}
          />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
