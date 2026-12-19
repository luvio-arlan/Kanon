function canonicalizeDraft(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeDraft);
  }
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(rec).sort()) {
      const next = rec[key];
      if (next !== undefined) {
        sorted[key] = canonicalizeDraft(next);
      }
    }
    return sorted;
  }
  return value;
}

export function stableDraftHash(value: unknown): string {
  return JSON.stringify(canonicalizeDraft(value));
}

export function isDraftEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  return stableDraftHash(a) === stableDraftHash(b);
}

interface StoredEnvelope {
  baseVersion: string;
  value: unknown;
}

function isEnvelope(raw: unknown): raw is StoredEnvelope {
  if (!raw || typeof raw !== "object") return false;
  const rec = raw as { baseVersion?: unknown; value?: unknown };
  return typeof rec.baseVersion === "string" && "value" in rec;
}

export function readStoredDraft<T>(
  storageKey: string,
  validate: (candidate: unknown) => candidate is T,
): { baseVersion: string; value: T } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isEnvelope(parsed) || !validate(parsed.value)) return null;
    return { baseVersion: parsed.baseVersion, value: parsed.value };
  } catch (err) {
    void err;
    return null;
  }
}

export const DRAFT_KEY_PREFIX = "kanon-draft:";

export function draftStorageKey(thesisId: string, slot: string): string {
  return `${DRAFT_KEY_PREFIX}${thesisId}:${slot}`;
}

export const DRAFT_STORAGE_FAILURE_MESSAGE =
  "本地草稿无法保存：浏览器存储已满或处于隐私模式，关闭页面前请确认已同步到服务器。";

type DraftStorageFailureHandler = (storageKey: string) => void;
let draftStorageFailureHandler: DraftStorageFailureHandler | null = null;

export function setDraftStorageFailureHandler(handler: DraftStorageFailureHandler | null) {
  draftStorageFailureHandler = handler;
}

export function writeLocalDraftJson(storageKey: string, payload: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
    return true;
  } catch (err) {
    void err;
    draftStorageFailureHandler?.(storageKey);
    return false;
  }
}

export function writeStoredDraft(storageKey: string, baseVersion: string, value: unknown): boolean {
  return writeLocalDraftJson(storageKey, { baseVersion, value });
}

export function clearStoredDraft(storageKey: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(storageKey);
    return true;
  } catch (err) {
    void err;
    return false;
  }
}
