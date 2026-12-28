import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { McpRemoteTool } from "../../../contracts/ops/mcp-connection-contracts";
import { createMemoryKanonDb, type KanonDb } from "../../client";
import { mcpConnectionsTable } from "../../schema";
import { registerUser } from "../auth-store";
import { withSystemContext, withTenantContext } from "../security/tenant-context";
import {
  createMcpConnection,
  deleteMcpConnection,
  getMcpConnection,
  listActiveMcpConnections,
  listMcpConnections,
  updateMcpConnection,
} from "./mcp-connections-store";

const SECRET = "fixture-mcp-access-value-9876";
const URL_A = "https://mcp.example.com/sse";

const tool = (name: string, allowed: boolean): McpRemoteTool => ({
  name,
  description: name,
  inputSchema: { type: "object" },
  readOnly: allowed,
  allowed,
});

describe("mcp_connections", () => {
  let db: KanonDb;
  let close: () => Promise<void>;
  let userA: string;
  let userB: string;

  async function register(phone: string) {
    const res = await withSystemContext(db, "auth_bootstrap", (tx) =>
      registerUser(tx, {
        phone,
        password: "Password123!",
        confirmPassword: "Password123!",
        displayName: phone.slice(-4),
        seedStarterWorkspace: false,
      }),
    );
    return res.user.id;
  }

  beforeAll(async () => {
    const mem = await createMemoryKanonDb({ enforceRls: true });
    db = mem.db;
    close = mem.close;
    userA = await register("+8613800007001");
    userB = await register("+8613800007002");
  });

  afterAll(async () => {
    await close();
  });

  const createForA = () =>
    withTenantContext(db, userA, (tx) =>
      createMcpConnection(tx, userA, {
        name: "研报库",
        url: URL_A,
        authKind: "bearer",
        credentials: { accessToken: SECRET },
        tools: [tool("search", true), tool("delete_page", false)],
      }),
    );

  it("stores credentials encrypted and never returns them in a summary", async () => {
    const created = await createForA();
    expect(created?.tokenHint).toBe("••••9876");
    const [row] = await withTenantContext(db, userA, (tx) => tx.select().from(mcpConnectionsTable));
    expect(JSON.stringify(row)).not.toContain(SECRET);
    const summaries = await withTenantContext(db, userA, (tx) => listMcpConnections(tx, userA));
    expect(JSON.stringify(summaries)).not.toContain(SECRET);
    const record = await withTenantContext(db, userA, (tx) =>
      getMcpConnection(tx, userA, created?.id ?? ""),
    );
    expect(record?.credentials?.accessToken).toBe(SECRET);
  });

  it("keeps one connection per address and lists only enabled, connected ones as active", async () => {
    expect(await createForA()).toBeNull();
    const active = await withTenantContext(db, userA, (tx) => listActiveMcpConnections(tx, userA));
    expect(active).toHaveLength(1);
    const id = active[0]?.id ?? "";
    await withTenantContext(db, userA, (tx) =>
      updateMcpConnection(tx, userA, id, { enabled: false }),
    );
    expect(
      await withTenantContext(db, userA, (tx) => listActiveMcpConnections(tx, userA)),
    ).toHaveLength(0);
    await withTenantContext(db, userA, (tx) =>
      updateMcpConnection(tx, userA, id, { enabled: true, status: "needs_auth" }),
    );
    expect(
      await withTenantContext(db, userA, (tx) => listActiveMcpConnections(tx, userA)),
    ).toHaveLength(0);
  });

  it("blocks every cross-tenant read and write under forced RLS", async () => {
    const [mine] = await withTenantContext(db, userA, (tx) => listMcpConnections(tx, userA));
    const id = mine?.id ?? "";
    const asB = <T>(fn: (tx: KanonDb) => Promise<T>) => withTenantContext(db, userB, fn);
    expect(await asB((tx) => tx.select().from(mcpConnectionsTable))).toHaveLength(0);
    expect(await asB((tx) => getMcpConnection(tx, userA, id))).toBeNull();
    expect(await asB((tx) => updateMcpConnection(tx, userA, id, { enabled: true }))).toBeNull();
    expect(await asB((tx) => deleteMcpConnection(tx, userA, id))).toBe(false);
    await expect(
      asB((tx) => createMcpConnection(tx, userA, { name: "x", url: "https://evil.example/mcp" })),
    ).rejects.toThrow();
  });
});
