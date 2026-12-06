import type { CommandActionItem } from "@kanon/ui";
import { IconPencil } from "@tabler/icons-react";
import { FRICTION_NOTE_SHORTCUT, openFrictionNote } from "../lib/friction-note-trigger";

export function buildFrictionNoteCommandItem(): CommandActionItem {
  return {
    id: "friction-note",
    label: "记一笔",
    shortcut: FRICTION_NOTE_SHORTCUT,
    keywords: ["反馈", "摩擦", "feedback", "note"],
    icon: <IconPencil size={16} stroke={1.5} />,
    onSelect: openFrictionNote,
  };
}
