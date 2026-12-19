export function buildContentSecurityPolicy(options: { nonce?: string; isProd: boolean }): string {
  const evalSource = options.isProd ? "" : " 'unsafe-eval'";
  const scriptSrc = options.nonce
    ? `script-src 'self' 'nonce-${options.nonce}' 'strict-dynamic'${evalSource}`
    : `script-src 'self' 'unsafe-inline'${evalSource}`;
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const NONCE_ROUTE_RE = /^\/(?:$|(?:login|register|lab)(?:\/|$)|thesis\/)/;

export function usesScriptNonce(pathname: string): boolean {
  return NONCE_ROUTE_RE.test(pathname);
}

export function createScriptNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
