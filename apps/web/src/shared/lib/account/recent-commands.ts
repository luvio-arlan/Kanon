import type { CommandActionGroup } from "@kanon/ui";

export const RECENT_COMMANDS_KEY = "kanon-recent-commands-v1";
const MAX_RECENT = 4;

function eligible(id: string) {
  return id.length > 0 && id.length <= 150 && !/^(?:run-|delete-|archive-|sign-out)/.test(id);
}
export function readRecents(owner?: string): string[] {
  if (!owner || typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(RECENT_COMMANDS_KEY);
    const saved = raw && JSON.parse(raw);
    if (saved?.owner !== owner || !Array.isArray(saved.ids)) return [];
    const ids: string[] = saved.ids.filter((id: unknown) => typeof id === "string" && eligible(id));
    return [...new Set(ids)].slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function rememberCommand(owner: string | undefined, id: string) {
  if (!owner || !eligible(id)) return;
  try {
    const ids = [id, ...readRecents(owner).filter((previous) => previous !== id)].slice(
      0,
      MAX_RECENT,
    );
    window.sessionStorage.setItem(RECENT_COMMANDS_KEY, JSON.stringify({ owner, ids }));
  } catch {
    return;
  }
}

export function clearRecents() {
  try {
    window.sessionStorage.removeItem(RECENT_COMMANDS_KEY);
  } catch {
    return;
  }
}

export function recentGroups(
  groups: CommandActionGroup[],
  ids: readonly string[],
): CommandActionGroup[] {
  const lookup = new Map(
    groups.filter((g) => !g.secondary).flatMap((g) => g.items.map((i) => [i.id, i] as const)),
  );
  const recent = ids
    .filter(eligible)
    .map((id) => lookup.get(id))
    .filter((item) => item !== undefined);
  if (!recent.length) return groups;
  const chosen = new Set(recent);
  return [
    { heading: "最近使用", items: recent },
    ...groups
      .map((g) => ({ ...g, items: g.items.filter((i) => !chosen.has(i)) }))
      .filter((g) => g.items.length),
  ];
}
