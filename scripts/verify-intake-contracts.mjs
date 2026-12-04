import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";

function buildCompressedHkexPdfBase64() {
  const pageStream = [
    "BT",
    "1 0 0 1 50 760 Tm (Consolidated Income Statement) Tj",
    "1 0 0 1 50 740 Tm (IFRS basis - RMB million) Tj",
    "1 0 0 1 50 720 Tm (Line Item) Tj",
    "1 0 0 1 240 720 Tm (2025) Tj",
    "1 0 0 1 340 720 Tm (2024) Tj",
    "1 0 0 1 50 700 Tm [(Revenue) -700 (660,300) -700 (609,015)] TJ",
    "1 0 0 1 50 680 Tm [(Gross profit) -700 (349,200) -700 (293,100)] TJ",
    "1 0 0 1 50 660 Tm (FY2025 revenue was HK$ million / RMB'000 520,000 across regions.) Tj",
    "ET",
  ].join("\n");

  const compressed = deflateSync(Buffer.from(pageStream, "latin1"));
  const parts = [
    Buffer.from("%PDF-1.4\n", "latin1"),
    Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"),
    Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n", "latin1"),
    Buffer.from("3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n", "latin1"),
    Buffer.from(
      `4 0 obj\n<< /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
      "latin1",
    ),
    compressed,
    Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
  ];
  return Buffer.concat(parts).toString("base64");
}

export async function verifyIntakeContracts({ fetchJson, nvdaId, cookieA, cookieB }) {
  const endpoint = `/api/theses/${nvdaId}/intake`;

  // 1. Unauthenticated GET -> 401
  const unauth = await fetchJson(endpoint);
  assert.equal(unauth.status, 401);

  // 2. CSRF blocked POST -> 403
  const csrf = await fetchJson(
    endpoint,
    {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({
        op: "extract",
        title: "CSRF Block",
        sourceKind: "filing_text",
        docVersion: "v1",
        authorized: false,
        allowOutboundLlm: false,
        text: "FY2025 revenue was US$ 10 billion.",
      }),
    },
    cookieA,
  );
  assert.equal(csrf.status, 403);

  // 3. Unauthorized outbound LLM block -> 403 unauthorized_document
  const unauthLlm = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "extract",
        title: "Restricted Broker Call",
        sourceKind: "earnings_transcript",
        docVersion: "v1",
        authorized: false,
        allowOutboundLlm: true,
        text: "FY2025 revenue was US$ 10 billion.",
      }),
    },
    cookieA,
  );
  assert.equal(unauthLlm.status, 403);
  assert.equal(unauthLlm.data.code, "unauthorized_document");

  // 4. Extract compressed digital HKEX PDF -> 201, ready + ambiguous, notes count unchanged
  const notesBefore = await fetchJson(`/api/theses/${nvdaId}/notes`, {}, cookieA);
  assert.equal(notesBefore.status, 200);
  const noteCountBefore = notesBefore.data.notes.length;

  const extracted = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "extract",
        title: "0700.HK Annual Report 2025",
        sourceKind: "hkex_pdf",
        docVersion: "ar-2025-v1",
        authorized: false,
        allowOutboundLlm: false,
        pdfBase64: buildCompressedHkexPdfBase64(),
      }),
    },
    cookieA,
  );
  assert.equal(extracted.status, 201);
  assert.ok(typeof extracted.data.createdDocumentId === "string");

  const docCands = extracted.data.candidates.filter(
    (c) => c.documentId === extracted.data.createdDocumentId,
  );
  const readyCands = docCands.filter((c) => c.status === "ready");
  const ambCand = docCands.find((c) => c.status === "ambiguous");
  assert.ok(readyCands.length >= 3, `Expected >= 3 ready candidates, got ${readyCands.length}`);
  assert.ok(ambCand, "Expected at least 1 ambiguous candidate from conflicting-unit line");
  assert.equal(ambCand.value, null);

  const notesAfterExtract = await fetchJson(`/api/theses/${nvdaId}/notes`, {}, cookieA);
  assert.equal(notesAfterExtract.status, 200);
  assert.equal(notesAfterExtract.data.notes.length, noteCountBefore);

  // 5. Adopt ambiguous candidate -> 422 AMBIGUOUS_CANDIDATE
  const adoptAmb = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "adopt",
        candidateId: ambCand.id,
        target: "research_note",
      }),
    },
    cookieA,
  );
  assert.equal(adoptAmb.status, 422);
  assert.equal(adoptAmb.data.code, "AMBIGUOUS_CANDIDATE");

  // 6. Adopt first ready candidate into research_note -> 200, notes count +1
  const [firstReady, secondReady, thirdReady] = readyCands;
  const adoptNote = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "adopt",
        candidateId: firstReady.id,
        target: "research_note",
      }),
    },
    cookieA,
  );
  assert.equal(adoptNote.status, 200);
  assert.ok(typeof adoptNote.data.adoptedRefId === "string");
  assert.equal(adoptNote.data.candidates.find((c) => c.id === firstReady.id)?.status, "adopted");
  const notesAfterAdopt = await fetchJson(`/api/theses/${nvdaId}/notes`, {}, cookieA);
  assert.equal(notesAfterAdopt.status, 200);
  assert.equal(notesAfterAdopt.data.notes.length, noteCountBefore + 1);

  // 7. Non-USD monetary candidate -> guidance_commitment refused (422 CURRENCY_MISMATCH)
  const badGuidanceCurrency = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "adopt",
        candidateId: secondReady.id,
        target: "guidance_commitment",
      }),
    },
    cookieA,
  );
  assert.equal(badGuidanceCurrency.status, 422);
  assert.equal(badGuidanceCurrency.data.code, "CURRENCY_MISMATCH");

  // 7b. Extract authorized transcript pct guidance & adopt -> 200 draft_legacy + per-doc GET query
  const transcriptExtract = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "extract",
        title: "Authorized Q1 Guidance Call",
        sourceKind: "earnings_transcript",
        docVersion: "call-2026-q1",
        authorized: true,
        allowOutboundLlm: false,
        text: "For FY2026 Q1, Non-GAAP gross margin is expected to be 74.5%.",
      }),
    },
    cookieA,
  );
  assert.equal(transcriptExtract.status, 201);
  const gmCand = transcriptExtract.data.candidates.find(
    (c) =>
      c.documentId === transcriptExtract.data.createdDocumentId &&
      c.metric === "gross_margin" &&
      c.status === "ready",
  );
  assert.ok(gmCand, "Expected ready gross_margin candidate from authorized transcript");
  const adoptGuidance = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "adopt",
        candidateId: gmCand.id,
        target: "guidance_commitment",
      }),
    },
    cookieA,
  );
  assert.equal(adoptGuidance.status, 200);
  assert.ok(typeof adoptGuidance.data.adoptedRefId === "string");
  const guidanceList = await fetchJson(`/api/theses/${nvdaId}/guidance`, {}, cookieA);
  assert.equal(guidanceList.status, 200);
  const createdDraft = guidanceList.data.items.find(
    (g) => g.id === adoptGuidance.data.adoptedRefId,
  );
  assert.ok(createdDraft, "Adopted guidance draft should appear in guidance ledger");
  assert.equal(createdDraft.status, "draft_legacy");

  const docScoped = await fetchJson(
    `${endpoint}?documentId=${encodeURIComponent(extracted.data.createdDocumentId)}`,
    {},
    cookieA,
  );
  assert.equal(docScoped.status, 200);
  assert.ok(
    docScoped.data.candidates.every((c) => c.documentId === extracted.data.createdDocumentId),
  );

  // 8. Reject remaining candidate -> 200, status becomes rejected
  const rejected = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "reject",
        candidateId: thirdReady.id,
        reason: "人工核验后暂不采纳",
      }),
    },
    cookieA,
  );
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.candidates.find((c) => c.id === thirdReady.id)?.status, "rejected");

  // 9. Tenant B isolation -> 404 on GET and POST
  const tenantBGet = await fetchJson(endpoint, {}, cookieB);
  assert.equal(tenantBGet.status, 404);
  const tenantBPost = await fetchJson(
    endpoint,
    {
      method: "POST",
      body: JSON.stringify({
        op: "reject",
        candidateId: ambCand.id,
      }),
    },
    cookieB,
  );
  assert.equal(tenantBPost.status, 404);
}
