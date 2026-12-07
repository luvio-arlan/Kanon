import assert from "node:assert/strict";

/** WP3 discipline rules + decision loop: rule upsert, tick integration, append-only decisions. */

const DISCIPLINE_KINDS = [
  "irr_ladder_entry",
  "kpi_falsified",
  "position_limit_breach",
  "review_overdue",
];

async function enableDisciplineRules(fetchJson, cookieA) {
  for (const kind of DISCIPLINE_KINDS) {
    const configJson = kind === "review_overdue" ? { graceDays: 14 } : {};
    const res = await fetchJson(
      "/api/inbox",
      { method: "POST", body: JSON.stringify({ op: "upsert_rule", kind, configJson }) },
      cookieA,
    );
    assert.equal(res.status, 201, `WP3: enabling ${kind} failed ${JSON.stringify(res.data)}`);
  }
  const badGrace = await fetchJson(
    "/api/inbox",
    {
      method: "POST",
      body: JSON.stringify({
        op: "upsert_rule",
        kind: "review_overdue",
        configJson: { graceDays: 0 },
      }),
    },
    cookieA,
  );
  assert.equal(badGrace.status, 400);
  const tick = await fetchJson("/api/internal/jobs/tick", {
    method: "POST",
    headers: { authorization: "Bearer test-cron-secret-wave-u" },
  });
  assert.equal(tick.status, 200, "WP3: tick must evaluate discipline rules without failing");
  assert.equal(tick.data.cron?.state, "ok");
  const inbox = await fetchJson("/api/inbox", {}, cookieA);
  const kinds = new Set(inbox.data.rules.map((r) => r.kind));
  for (const kind of DISCIPLINE_KINDS) assert.ok(kinds.has(kind), `WP3: ${kind} rule missing`);
}

async function createAlert(fetchJson, cookie, kind, thesisId) {
  const res = await fetchJson(
    "/api/inbox",
    {
      method: "POST",
      body: JSON.stringify({
        kind,
        thesisId,
        severity: "warn",
        title: `${kind} 事实`,
        body: "事实",
      }),
    },
    cookie,
  );
  assert.equal(res.status, 201);
  return res.data.id;
}

export async function verifyDisciplineContracts({ fetchJson, nvdaId, cookieA, cookieB }) {
  await enableDisciplineRules(fetchJson, cookieA);
  const decide = (payload, cookie, headers = {}) =>
    fetchJson(
      "/api/inbox/decisions",
      { method: "POST", body: JSON.stringify(payload), headers },
      cookie,
    );
  const entry = await createAlert(fetchJson, cookieA, "irr_ladder_entry", nvdaId);
  const breach = await createAlert(fetchJson, cookieA, "position_limit_breach", nvdaId);

  assert.equal((await decide({ inboxItemId: entry, decision: "executed" }, "")).status, 401);
  const csrf = await decide({ inboxItemId: entry, decision: "executed" }, cookieA, {
    "Sec-Fetch-Site": "cross-site",
  });
  assert.equal(csrf.status, 403, "WP3: decisions must pass CSRF");
  const noReason = await decide(
    { inboxItemId: breach, decision: "dismissed", reason: " " },
    cookieA,
  );
  assert.equal(noReason.status, 400, "WP3: dismissing requires a reason");
  const spoof = await decide(
    { inboxItemId: breach, decision: "executed", userId: "someone-else" },
    cookieA,
  );
  assert.equal(spoof.status, 400, "WP3: decision body must be strict");
  assert.equal((await decide({ inboxItemId: entry, decision: "executed" }, cookieB)).status, 404);

  const executed = await decide({ inboxItemId: entry, decision: "executed" }, cookieA);
  assert.equal(executed.status, 201, JSON.stringify(executed.data));
  assert.deepEqual(executed.data.prefill, { ticker: "NVDA", thesisId: nvdaId, action: "buy" });
  const dismissed = await decide(
    { inboxItemId: breach, decision: "dismissed", reason: "季末再平衡" },
    cookieA,
  );
  assert.equal(dismissed.status, 201);
  assert.equal(dismissed.data.prefill, null);
  const again = await decide(
    { inboxItemId: entry, decision: "dismissed", reason: "改主意" },
    cookieA,
  );
  assert.equal(again.status, 409, "WP3: decisions are immutable once recorded");
  assert.equal(again.data.code, "ALREADY_DECIDED");

  const manual = await createAlert(fetchJson, cookieA, "manual", null);
  const ineligible = await decide({ inboxItemId: manual, decision: "executed" }, cookieA);
  assert.equal(ineligible.status, 422);

  const inbox = await fetchJson("/api/inbox", {}, cookieA);
  const byId = new Map(inbox.data.items.map((i) => [i.id, i]));
  assert.equal(byId.get(entry)?.decision?.decision, "executed");
  assert.equal(byId.get(breach)?.decision?.reason, "季末再平衡");
  assert.ok(byId.get(breach)?.readAt, "WP3: deciding marks the alert read");
  assert.equal(byId.get(manual)?.decision, null);
}
