import { clearProviderSecrets } from "../client-provider-storage";
import { DRAFT_KEY_PREFIX } from "../draft-storage";
import { RECENT_COMMANDS_KEY } from "./recent-commands";

export const SESSION_OWNER_KEY = "kanon-session-owner";

function storages(): Storage[] {
  if (typeof window === "undefined") return [];
  const out: Storage[] = [];
  for (const pick of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      out.push(pick());
    } catch (err) {
      void err;
    }
  }
  return out;
}

function removeDraftKeys(store: Storage) {
  const doomed: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(DRAFT_KEY_PREFIX)) doomed.push(key);
  }
  for (const key of doomed) store.removeItem(key);
}

export function clearAccountLocalData(): void {
  clearProviderSecrets();
  for (const store of storages()) {
    try {
      removeDraftKeys(store);
      store.removeItem(SESSION_OWNER_KEY);
      store.removeItem(RECENT_COMMANDS_KEY);
    } catch (err) {
      void err;
    }
  }
}

export function adoptSessionOwner(userId: string): void {
  const [local] = storages();
  if (!local) return;
  try {
    const previous = local.getItem(SESSION_OWNER_KEY);
    if (previous && previous !== userId) clearAccountLocalData();
    local.setItem(SESSION_OWNER_KEY, userId);
  } catch (err) {
    void err;
  }
}

export async function signOutAndClearLocalData<R extends { ok: boolean; status: number }>(
  logout: () => Promise<R>,
): Promise<R> {
  const res = await logout();
  if (res.ok || res.status === 401) clearAccountLocalData();
  return res;
}
