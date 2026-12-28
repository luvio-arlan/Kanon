import crypto from "node:crypto";
import { z } from "zod";
import {
  McpRequestError,
  mcpFetch,
  readCappedJson,
  safeAuthorizeEndpoint,
  safeMcpEndpoint,
} from "./mcp-http";

const PENDING_TTL_MS = 10 * 60_000;
const REFRESH_SKEW_MS = 60_000;

export interface McpOAuthPending {
  state: string;
  codeVerifier: string;
  clientId: string;
  clientSecret?: string;
  tokenEndpoint: string;
  redirectUri: string;
  resource: string;
  expiresAt: number;
}

export interface McpOAuthCredentials {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  clientId?: string;
  clientSecret?: string;
  tokenEndpoint?: string;
  resource?: string;
}

interface AuthorizationServer {
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint: string;
  scope?: string;
}

const TokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  expires_in: z.coerce.number().positive().optional(),
});

const RegistrationSchema = z.object({
  client_id: z.string().min(1),
  client_secret: z.string().optional(),
});

const base64Url = (bytes: Buffer) => bytes.toString("base64url");

function unsupported(detail: string): McpRequestError {
  return new McpRequestError("auth", `${detail}可改用访问令牌接入。`);
}

function wellKnown(base: string, document: string): string[] {
  const { origin, pathname } = new URL(base);
  const path = pathname.replace(/\/+$/, "");
  const root = `${origin}/.well-known/${document}`;
  return path ? [`${root}${path}`, root] : [root];
}

async function fetchFirstJson(urls: readonly string[]): Promise<Record<string, unknown> | null> {
  for (const candidate of urls) {
    const url = safeMcpEndpoint(candidate);
    if (!url) continue;
    const res = await mcpFetch(url, { headers: { Accept: "application/json" } });
    if (res.ok) return readCappedJson(res);
    await res.body?.cancel().catch(() => undefined);
  }
  return null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

async function discover(url: string, challenge: string | null): Promise<AuthorizationServer> {
  const advertised = challenge?.match(/resource_metadata="([^"]+)"/i)?.[1];
  const resource = await fetchFirstJson([
    ...(advertised ? [advertised] : []),
    ...wellKnown(url, "oauth-protected-resource"),
  ]);
  const issuer =
    safeMcpEndpoint(strings(resource?.authorization_servers)[0]) ?? new URL(url).origin;
  const meta = await fetchFirstJson([
    ...wellKnown(issuer, "oauth-authorization-server"),
    ...wellKnown(issuer, "openid-configuration"),
  ]);
  const authorizationEndpoint = safeAuthorizeEndpoint(meta?.authorization_endpoint);
  const tokenEndpoint = safeMcpEndpoint(meta?.token_endpoint);
  const registrationEndpoint = safeMcpEndpoint(meta?.registration_endpoint);
  if (!authorizationEndpoint || !tokenEndpoint) {
    throw unsupported("该服务需要授权，但没有公布账号登录方式。");
  }
  if (!registrationEndpoint) throw unsupported("该服务不支持自动登记应用。");
  if (!strings(meta?.code_challenge_methods_supported).includes("S256")) {
    throw unsupported("该服务的账号登录不支持 PKCE。");
  }
  const requested = challenge?.match(/scope="([^"]+)"/i)?.[1];
  const scope = requested ?? (strings(resource?.scopes_supported).join(" ") || undefined);
  return { authorizationEndpoint, tokenEndpoint, registrationEndpoint, scope };
}

async function registerClient(endpoint: string, redirectUri: string) {
  const res = await mcpFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "KANON",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  const parsed = res.ok ? RegistrationSchema.safeParse(await readCappedJson(res)) : null;
  if (!parsed?.success) throw unsupported("该服务拒绝了应用登记。");
  return parsed.data;
}

export async function beginMcpAuthorization(params: {
  url: string;
  challenge: string | null;
  redirectUri: string;
  connectionId: string;
}): Promise<{ authorizeUrl: string; pending: McpOAuthPending }> {
  const server = await discover(params.url, params.challenge);
  const client = await registerClient(server.registrationEndpoint, params.redirectUri);
  const codeVerifier = base64Url(crypto.randomBytes(48));
  const state = `${params.connectionId}.${base64Url(crypto.randomBytes(24))}`;
  const authorize = new URL(server.authorizationEndpoint);
  const query: Record<string, string | undefined> = {
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: params.redirectUri,
    state,
    code_challenge: base64Url(crypto.createHash("sha256").update(codeVerifier).digest()),
    code_challenge_method: "S256",
    resource: params.url,
    scope: server.scope,
  };
  for (const [key, value] of Object.entries(query))
    if (value) authorize.searchParams.set(key, value);
  return {
    authorizeUrl: authorize.toString(),
    pending: {
      state,
      codeVerifier,
      clientId: client.client_id,
      clientSecret: client.client_secret,
      tokenEndpoint: server.tokenEndpoint,
      redirectUri: params.redirectUri,
      resource: params.url,
      expiresAt: Date.now() + PENDING_TTL_MS,
    },
  };
}

async function requestToken(
  client: { tokenEndpoint: string; clientId: string; clientSecret?: string; resource: string },
  grant: Record<string, string>,
): Promise<McpOAuthCredentials> {
  const body = new URLSearchParams({
    ...grant,
    client_id: client.clientId,
    resource: client.resource,
    ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
  });
  const res = await mcpFetch(client.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
  });
  const parsed = res.ok ? TokenSchema.safeParse(await readCappedJson(res)) : null;
  if (!parsed?.success) throw new McpRequestError("auth", "授权没有完成，请重新登录。");
  const { access_token, refresh_token, expires_in } = parsed.data;
  return {
    ...client,
    accessToken: access_token,
    refreshToken: refresh_token ?? grant.refresh_token,
    expiresAt: expires_in ? Date.now() + expires_in * 1000 : undefined,
  };
}

export function matchesPendingState(pending: McpOAuthPending | null, state: string): boolean {
  if (!pending || pending.expiresAt < Date.now()) return false;
  const expected = Buffer.from(pending.state);
  const actual = Buffer.from(state);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function finishMcpAuthorization(
  pending: McpOAuthPending,
  code: string,
): Promise<McpOAuthCredentials> {
  const { tokenEndpoint, clientId, clientSecret, resource } = pending;
  return requestToken(
    { tokenEndpoint, clientId, clientSecret, resource },
    {
      grant_type: "authorization_code",
      code,
      redirect_uri: pending.redirectUri,
      code_verifier: pending.codeVerifier,
    },
  );
}

export async function refreshMcpCredentials(
  credentials: McpOAuthCredentials,
): Promise<McpOAuthCredentials | null> {
  const { expiresAt, refreshToken, tokenEndpoint, clientId, clientSecret, resource } = credentials;
  if (!expiresAt || expiresAt - REFRESH_SKEW_MS > Date.now()) return null;
  if (!refreshToken || !tokenEndpoint || !clientId || !resource) {
    throw new McpRequestError("auth", "授权已过期，请重新登录。");
  }
  return requestToken(
    { tokenEndpoint, clientId, clientSecret, resource },
    { grant_type: "refresh_token", refresh_token: refreshToken },
  );
}
