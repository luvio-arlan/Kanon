import assert from "node:assert/strict";

const PATH = "/api/mcp/connections";
const json = (method, body, headers = {}) => ({ method, headers, body: JSON.stringify(body) });

async function verifyGuards(ctx, cookie) {
  const { fetchJson } = ctx;
  const draft = { name: "Contract", url: "https://mcp.example.com/mcp" };
  assert.equal((await fetchJson(PATH)).status, 401);
  assert.equal((await fetchJson(PATH, json("POST", draft))).status, 401);
  const crossSite = await fetchJson(
    PATH,
    json("POST", draft, { "Sec-Fetch-Site": "cross-site" }),
    cookie,
  );
  assert.equal(crossSite.status, 403);
  for (const url of [
    "https://169.254.169.254/mcp",
    "https://a.example/mcp?key=1",
    "nonsense-url",
  ]) {
    const refused = await fetchJson(PATH, json("POST", { ...draft, url }), cookie);
    assert.equal(refused.status, 400, `MCP address must be refused: ${url}`);
  }
  const unreachable = await fetchJson(
    PATH,
    json("POST", { ...draft, url: "https://kanon-contract.invalid/mcp" }),
    cookie,
  );
  assert.equal(unreachable.status, 422);
  assert.equal(unreachable.data.code, "MCP_UNREACHABLE");
}

export async function verifyMcpConnections(ctx, cookie) {
  const { BASE, fetchJson } = ctx;
  await verifyGuards(ctx, cookie);
  const list = await fetchJson(PATH, {}, cookie);
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.connections, []);
  assert.equal((await fetchJson(PATH, json("PATCH", { id: "mcp_missing" }), cookie)).status, 404);
  assert.equal(
    (await fetchJson(`${PATH}?id=mcp_missing`, { method: "DELETE" }, cookie)).status,
    404,
  );

  const callback = `${BASE}/api/mcp/oauth/callback?state=mcp_missing.x&code=y`;
  assert.equal((await fetch(callback, { redirect: "manual" })).status, 401);
  const finished = await fetch(callback, { redirect: "manual", headers: { Cookie: cookie } });
  assert.equal(finished.status, 303);
  assert.match(finished.headers.get("location") ?? "", /\/connected\?status=failed$/);
}
