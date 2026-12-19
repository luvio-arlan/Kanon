function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function resolveSafeRedirect(nextPath?: string | null, fallback = "/"): string {
  if (!nextPath?.startsWith("/") || nextPath.startsWith("//")) return fallback;
  if (nextPath.includes("\\") || hasControlChar(nextPath)) return fallback;
  return nextPath;
}

export function buildAuthUrl(mode: "login" | "register", nextPath?: string | null): string {
  const base = mode === "register" ? "/register" : "/login";
  const safe = resolveSafeRedirect(nextPath, "");
  return safe && safe !== "/" ? `${base}?next=${encodeURIComponent(safe)}` : base;
}
