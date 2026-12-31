"use client";
import type { CommandMenuProps } from "@kanon/ui/command-menu";
import dynamic from "next/dynamic";
import { useLayoutEffect, useState } from "react";
import { useCommandShortcut, useHasOpened } from "../../hooks/use-has-opened";
import { readRecents, recentGroups, rememberCommand } from "../../lib/account/recent-commands";
import { ignoreKey, ignorePlainShortcut, overlayVisible } from "../../lib/shortcuts";
import { withCommandUsage } from "../../lib/usage-tracker";

const CommandMenu = dynamic(() => import("@kanon/ui/command-menu").then((m) => m.CommandMenu), {
  ssr: false,
});
const ShortcutSheet = dynamic(() => import("./shortcut-sheet").then((m) => m.ShortcutSheet), {
  ssr: false,
});

function useShortcutHelp(open: boolean) {
  const [help, setHelp] = useState(false);
  useLayoutEffect(() => {
    function handle(event: KeyboardEvent) {
      if (help && event.key === "Escape" && !ignoreKey(event)) {
        event.preventDefault();
        setHelp(false);
        return;
      }
      if (
        open ||
        ignoreKey(event) ||
        ignorePlainShortcut(event) ||
        !["?", "？"].includes(event.key)
      )
        return;
      if (!help && overlayVisible()) return;
      event.preventDefault();
      setHelp(!help);
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [help, open]);
  return { help, setHelp };
}

export function WorkspaceCommands(p: CommandMenuProps & { owner?: string; canvas?: boolean }) {
  const { owner, canvas = false, groups, ...menu } = p;
  const { help, setHelp } = useShortcutHelp(p.open);
  useCommandShortcut(p.open, p.onOpenChange);
  const mounted = useHasOpened(p.open);
  const mountedHelp = useHasOpened(help);
  const ordered = mounted ? recentGroups(groups, readRecents(owner)) : groups;
  return (
    <>
      {mounted ? (
        <CommandMenu
          {...menu}
          groups={withCommandUsage(ordered)}
          onChosen={(id) => rememberCommand(owner, id)}
          onHelp={() => {
            p.onOpenChange(false);
            setHelp(true);
          }}
        />
      ) : null}
      {mountedHelp ? (
        <ShortcutSheet owner={owner} canvas={canvas} open={help} onOpenChange={setHelp} />
      ) : null}
    </>
  );
}
