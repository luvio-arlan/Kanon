import assert from "node:assert/strict";

export async function verifyAccountPlan({ fetchJson }, cookie) {
  assert.equal((await fetchJson("/api/account/plan")).status, 401);
  const res = await fetchJson("/api/account/plan", {}, cookie);
  assert.equal(res.status, 200);
  assert.equal(res.data.plan, "free");
  assert.equal(res.data.via, "default");
  for (const [name, meter] of Object.entries(res.data.usage)) {
    assert.ok(meter.limit >= 0 && meter.used >= 0, `Plan meter is invalid: ${name}`);
  }
  const services = await fetchJson("/api/mcp/connections", {}, cookie);
  assert.equal(services.data.limit, res.data.usage.mcpConnections.limit);
}
