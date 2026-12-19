import { type NextRequest, NextResponse } from "next/server";
import { buildContentSecurityPolicy, createScriptNonce, usesScriptNonce } from "./app/csp-policy";

const KANON_SESSION_COOKIE = "kanon_session";
const PUBLIC_PATHS = new Set(["/icon.svg", "/favicon.ico", "/login", "/register"]);
const STATIC_ASSET_RE =
  /\.(?:svg|png|jpe?g|webp|avif|gif|ico|css|js|map|txt|xml|webmanifest|woff2?)$/i;
const IS_PROD = process.env.NODE_ENV === "production";

function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (
    pathname === "/sample" ||
    pathname.startsWith("/sample/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/")
  ) {
    return true;
  }
  return STATIC_ASSET_RE.test(pathname);
}

function nextWithCsp(request: NextRequest): NextResponse {
  const nonce = usesScriptNonce(request.nextUrl.pathname) ? createScriptNonce() : undefined;
  const csp = buildContentSecurityPolicy({ nonce, isProd: IS_PROD });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  if (nonce) requestHeaders.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (/^\/sample\/[a-z0-9-]+$/i.test(pathname) && pathname !== pathname.toLowerCase()) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.toLowerCase();
    return NextResponse.redirect(url, 308);
  }
  if (isPublicRoute(pathname)) return nextWithCsp(request);

  const hasSession = Boolean(request.cookies.get(KANON_SESSION_COOKIE)?.value);
  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/" || search) {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }
  return nextWithCsp(request);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
