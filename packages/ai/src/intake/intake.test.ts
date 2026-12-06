import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { extractVerifiableDocumentIntake, IntakeAuthorizationError } from "./candidate-extractor";
import { parseToUnicodeCmap } from "./pdf-cmap";
import { extractDigitalPdfPages } from "./pdf-extractor";
import { extractTextFromPdfContentStream } from "./pdf-text-ops";

function buildSyntheticPdf(pageStreams: string[], options?: { compress?: boolean }): Uint8Array {
  const compress = options?.compress ?? true;
  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const kidsRefs: string[] = [];
  const pageObjs: Buffer[] = [];
  const contentObjs: Buffer[] = [];

  for (let i = 0; i < pageStreams.length; i += 1) {
    const pageObjId = 3 + i * 2;
    const contentObjId = 4 + i * 2;
    kidsRefs.push(`${pageObjId} 0 R`);
    pageObjs.push(
      Buffer.from(
        `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /Contents ${contentObjId} 0 R >>\nendobj\n`,
        "latin1",
      ),
    );
    const raw = Buffer.from(pageStreams[i] ?? "", "latin1");
    const body = compress ? deflateSync(raw) : raw;
    const filter = compress ? "/Filter /FlateDecode " : "";
    contentObjs.push(
      Buffer.concat([
        Buffer.from(
          `${contentObjId} 0 obj\n<< ${filter}/Length ${body.length} >>\nstream\n`,
          "latin1",
        ),
        body,
        Buffer.from("\nendstream\nendobj\n", "latin1"),
      ]),
    );
  }

  parts.push(Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"));
  parts.push(
    Buffer.from(
      `2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(" ")}] /Count ${pageStreams.length} >>\nendobj\n`,
      "latin1",
    ),
  );
  for (let i = 0; i < pageObjs.length; i += 1) {
    const p = pageObjs[i];
    const c = contentObjs[i];
    if (p) parts.push(p);
    if (c) parts.push(c);
  }
  parts.push(Buffer.from("%%EOF\n", "latin1"));
  return Uint8Array.from(Buffer.concat(parts));
}

describe("Wave W1-A Verifiable Document Intake (Pure TS PDF + Candidate Extractor)", () => {
  it("extracts compressed FlateDecode HKEX multi-column tables with normalized base-currency values and exact coordinates", () => {
    const page1Stream = [
      "BT",
      "1 0 0 1 50 760 Tm (Consolidated Income Statement) Tj",
      "1 0 0 1 50 740 Tm (IFRS basis - RMB million) Tj",
      "1 0 0 1 50 720 Tm (Line Item) Tj",
      "1 0 0 1 240 720 Tm (2025) Tj",
      "1 0 0 1 340 720 Tm (2024) Tj",
      "1 0 0 1 50 700 Tm [(Revenue) -700 (660,257) -700 (609,015)] TJ",
      "1 0 0 1 50 680 Tm [(Gross profit) -700 (349,246) -700 (293,109)] TJ",
      "1 0 0 1 50 660 Tm [(Profit for the year) -700 (196,467) -700 (118,048)] TJ",
      "ET",
    ].join("\n");

    const page2Stream = [
      "BT",
      "1 0 0 1 50 760 Tm (Consolidated Statement of Financial Position) Tj",
      "1 0 0 1 50 740 Tm (HK$'000) Tj",
      "1 0 0 1 50 720 Tm (Item) Tj",
      "1 0 0 1 240 720 Tm (2025) Tj",
      "1 0 0 1 340 720 Tm (2024) Tj",
      "1 0 0 1 50 700 Tm [(Cash and cash equivalents) -700 (145,200) -700 (121,800)] TJ",
      "1 0 0 1 50 680 Tm [(Capital expenditure) -700 (32,500) -700 (28,100)] TJ",
      "ET",
    ].join("\n");

    const pdfBytes = buildSyntheticPdf([page1Stream, page2Stream], { compress: true });
    const result = extractVerifiableDocumentIntake({
      title: "0700.HK Annual Report 2025",
      sourceKind: "hkex_pdf",
      docVersion: "ar-2025-v1",
      authorized: false,
      allowOutboundLlm: false,
      pdfBytes,
    });

    expect(result.pageCount).toBe(2);
    expect(result.notice).toBeUndefined();

    const rev2025 = result.candidates.find((c) => c.metric === "revenue" && c.period === "FY2025");
    expect(rev2025).toBeDefined();
    expect(rev2025?.status).toBe("ready");
    expect(rev2025?.value).toBe(660_257_000_000);
    expect(rev2025?.currency).toBe("CNY");
    expect(rev2025?.basis).toBe("ifrs");
    expect(rev2025?.page).toBe(1);
    expect(rev2025?.docVersion).toBe("ar-2025-v1");
    expect(rev2025?.tableOrRow).toContain("Consolidated Income Statement");
    expect(rev2025?.quote).toContain("660,257");

    const rev2024 = result.candidates.find((c) => c.metric === "revenue" && c.period === "FY2024");
    expect(rev2024?.value).toBe(609_015_000_000);

    const cash2025 = result.candidates.find((c) => c.metric === "cash" && c.period === "FY2025");
    expect(cash2025?.status).toBe("ready");
    expect(cash2025?.page).toBe(2);
    expect(cash2025?.currency).toBe("HKD");
    expect(cash2025?.value).toBe(145_200_000);
  });

  it("extracts authorized English and Chinese earnings transcripts with status ready", () => {
    const transcript = [
      "--- Page 1 ---",
      "FY2026 Q1 Non-GAAP gross margin reached 74.8% driven by Blackwell rack scale ramp.",
      "FY2026 Q1 GAAP revenue was US$ 44.1 billion with strong hyperscaler demand.",
      "--- Page 2 ---",
      "2025年公司经调整营业收入达到人民币168.5亿元，自由现金流人民币42.3亿元。",
      "FY2025 摊薄每股盈利 HK$ 4.85，资本开支港币百万元 1,250。",
    ].join("\n");

    const result = extractVerifiableDocumentIntake({
      title: "Q1 FY26 Earnings Transcript",
      sourceKind: "earnings_transcript",
      docVersion: "call-q1-26",
      authorized: true,
      allowOutboundLlm: false,
      text: transcript,
    });

    expect(result.pageCount).toBe(2);

    const gm = result.candidates.find((c) => c.metric === "gross_margin");
    expect(gm?.status).toBe("ready");
    expect(gm?.value).toBe(74.8);
    expect(gm?.unit).toBe("pct");
    expect(gm?.basis).toBe("non_gaap");
    expect(gm?.period).toBe("FY2026 Q1");
    expect(gm?.page).toBe(1);

    const revUsd = result.candidates.find((c) => c.metric === "revenue" && c.currency === "USD");
    expect(revUsd?.status).toBe("ready");
    expect(revUsd?.value).toBe(44_100_000_000);
    expect(revUsd?.basis).toBe("gaap");

    const revCny = result.candidates.find((c) => c.metric === "revenue" && c.currency === "CNY");
    expect(revCny?.status).toBe("ready");
    expect(revCny?.value).toBe(16_850_000_000);
    expect(revCny?.basis).toBe("non_ifrs");
    expect(revCny?.page).toBe(2);

    const eps = result.candidates.find((c) => c.metric === "diluted_eps");
    expect(eps?.status).toBe("ready");
    expect(eps?.value).toBe(4.85);
    expect(eps?.currency).toBe("HKD");
  });

  it("marks conflicting-unit, conflicting-period, missing-unit, and conflicting-basis rows as ambiguous with value null", () => {
    const ambiguousDoc = [
      "FY2025 revenue was HK$ million / RMB'000 520,000 across regions.",
      "FY2024 / FY2025 revenue was RMB 120 million in preliminary disclosure.",
      "FY2025 Revenue 158,400 without any currency or scale unit.",
      "FY2025 IFRS / Non-IFRS diluted EPS of HK$ 3.20 per share.",
    ].join("\n");

    const result = extractVerifiableDocumentIntake({
      title: "Ambiguous Disclosure Test",
      sourceKind: "filing_text",
      docVersion: "amb-v1",
      authorized: true,
      text: ambiguousDoc,
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(4);
    for (const cand of result.candidates) {
      expect(cand.status).toBe("ambiguous");
      expect(cand.value).toBeNull();
      expect(cand.reason).toBeTruthy();
    }
  });

  it("enforces fail-closed authorization when authorized=false and allowOutboundLlm=true", () => {
    expect(() =>
      extractVerifiableDocumentIntake({
        title: "Restricted Broker Transcript",
        sourceKind: "earnings_transcript",
        docVersion: "restricted-v1",
        authorized: false,
        allowOutboundLlm: true,
        text: "FY2025 revenue was US$ 10 billion.",
      }),
    ).toThrow(IntakeAuthorizationError);

    try {
      extractVerifiableDocumentIntake({
        title: "Restricted Broker Transcript",
        sourceKind: "earnings_transcript",
        docVersion: "restricted-v1",
        authorized: false,
        allowOutboundLlm: true,
        text: "FY2025 revenue was US$ 10 billion.",
      });
    } catch (err) {
      expect(err).toBeInstanceOf(IntakeAuthorizationError);
      if (err instanceof IntakeAuthorizationError) {
        expect(err.code).toBe("unauthorized_document");
      }
    }

    // Local extraction without outbound LLM still succeeds deterministically
    const localOnly = extractVerifiableDocumentIntake({
      title: "Local Only HKEX Filing",
      sourceKind: "filing_text",
      docVersion: "local-v1",
      authorized: false,
      allowOutboundLlm: false,
      text: "FY2025 IFRS revenue was HK$ 25.5 billion.",
    });
    expect(localOnly.candidates).toHaveLength(1);
    expect(localOnly.candidates[0]?.status).toBe("ready");
    expect(localOnly.candidates[0]?.value).toBe(25_500_000_000);
  });

  it("rejects scanned/empty and encrypted PDFs honestly without fabricating candidates", () => {
    const emptyPdf = buildSyntheticPdf(["q 100 0 0 100 0 0 cm /Im1 Do Q"], { compress: true });
    const scannedPdfRes = extractDigitalPdfPages(emptyPdf);
    expect(scannedPdfRes.ok).toBe(false);
    if (!scannedPdfRes.ok) expect(scannedPdfRes.reason).toBe("scanned_or_empty_pdf");

    const intakeRes = extractVerifiableDocumentIntake({
      title: "Scanned Scan-Only PDF",
      sourceKind: "hkex_pdf",
      docVersion: "scan-v1",
      authorized: true,
      pdfBytes: emptyPdf,
    });
    expect(intakeRes.candidates).toHaveLength(0);
    expect(intakeRes.notice).toContain("扫描件");

    const encryptedBytes = Uint8Array.from(
      Buffer.from("%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF", "latin1"),
    );
    const encRes = extractDigitalPdfPages(encryptedBytes);
    expect(encRes.ok).toBe(false);
    if (!encRes.ok) expect(encRes.reason).toBe("encrypted_pdf");
  });
});

function candidates(text: string) {
  return extractVerifiableDocumentIntake({
    text,
    title: "Fixture",
    sourceKind: "earnings_transcript",
    docVersion: "v1",
    authorized: true,
  }).candidates;
}

it.each([
  ["FY2025 revenue USD (12,345).", -12345],
  ["FY2025 revenue HKD 7 万元", 70000],
  ["FY2025 revenue of 50 (USD)", null],
  ["FY2025 gross margin improved by 2 percent to 35%", 35],
  ["FY2025 gross margin improved by 2 percent", null],
  ["HK$ million\nFY2025 revenue USD 2 billion", null],
  ["HK$ million\nFY2025 revenue HKD 2 thousand", null],
  ["FY2025 revenue USD 10 to 12 million", null],
  ["HK$ million\n2025 | 2024\nRevenue | 1 | 2 | 3", null],
  ["FY2025 gross margin expanded by 50 bps", null],
  ["GAAP / Non-GAAP\n2025\nRevenue USD 4 million", null],
  ["HK$ million\n2025\nFinancial highlights\nRevenue | 10", null],
] as const)("interprets %s conservatively", (text, value) => {
  expect(candidates(text)[0]).toMatchObject({
    value,
    status: value === null ? "ambiguous" : "ready",
  });
});

it("preserves numeric cells and verbatim inherited-period clauses", () => {
  expect(
    candidates("USD million\n2025 | 2024\nRevenue | 2020 | 1800").map((c) => [c.period, c.value]),
  ).toEqual([
    ["FY2025", 2020e6],
    ["FY2024", 1800e6],
  ]);
  expect(
    candidates("2025年公司经调整营业收入达到人民币168.5亿元，自由现金流人民币42.3亿元。")[1],
  ).toMatchObject({ period: "FY2025", basis: "non_ifrs", quote: "自由现金流人民币42.3亿元。" });
});

it("bounds Unicode ranges, total inflation, objects and streams", () => {
  expect(
    parseToUnicodeCmap(
      "beginbfrange <20000000000000> <20000000000001> <0041> <01> <02> <10ffff> endbfrange",
    ).size,
  ).toBe(0);
  const large = " ".repeat(6 * 1024 * 1024);
  for (const pdf of [
    buildSyntheticPdf([large, large, large]),
    buildSyntheticPdf(Array(201).fill("BT (A) Tj ET")),
    Buffer.from(
      `%PDF-1.4\n${Array.from({ length: 2001 }, (_, i) => `${i} 0 obj <<>> endobj`).join("\n")}`,
    ),
  ])
    expect(extractDigitalPdfPages(pdf)).toMatchObject({ ok: false, reason: "invalid_pdf" });
});

it("uses Kids order and inherited per-font Unicode mappings", () => {
  const pdf = Buffer.from(
    buildSyntheticPdf(["BT /F1 9 Tf <01> Tj /F2 9 Tf <01> Tj ET", "BT (first) Tj ET"], {
      compress: false,
    }),
  )
    .toString("latin1")
    .replace("[3 0 R 5 0 R]", "[5 0 R 3 0 R] /Resources 7 0 R");
  const resources = `7 0 obj << /Font << /F1 8 0 R /F2 9 0 R >> >> endobj\n8 0 obj << /ToUnicode 10 0 R >> endobj\n9 0 obj << /ToUnicode 11 0 R >> endobj\n`;
  const maps = ["0041", "0042"]
    .map(
      (dst, i) =>
        `${10 + i} 0 obj <<>>\nstream\nbeginbfchar <01> <${dst}> endbfchar\nendstream\nendobj`,
    )
    .join("\n");
  expect(
    extractDigitalPdfPages(Buffer.from(pdf.replace("%%EOF", `${resources}${maps}\n%%EOF`))),
  ).toMatchObject({
    pages: [
      { page: 1, text: "first" },
      { page: 2, text: "AB" },
    ],
  });
});

it("normalizes 1Q2025 quarterly labels, skips tagged PDF inline dicts, and supports incremental PDF updates", () => {
  const q1 = candidates("1Q2025 IFRS revenue was US$ 10 billion.");
  expect(q1).toHaveLength(1);
  expect(q1[0]).toMatchObject({
    metric: "revenue",
    period: "FY2025 Q1",
    value: 10_000_000_000,
    currency: "USD",
    basis: "ifrs",
    status: "ready",
  });

  const taggedPdf = buildSyntheticPdf(
    [
      "BT /P <</MCID 0 /Lang (en-US)>> BDC 1 0 0 1 50 720 Tm (FY2025 IFRS revenue was US$ 12 billion.) Tj EMC ET",
    ],
    { compress: false },
  );
  const taggedRes = extractVerifiableDocumentIntake({
    title: "Tagged HKEX PDF",
    sourceKind: "hkex_pdf",
    docVersion: "tagged-v1",
    authorized: true,
    pdfBytes: taggedPdf,
  });
  expect(taggedRes.candidates).toHaveLength(1);
  expect(taggedRes.candidates[0]).toMatchObject({
    metric: "revenue",
    period: "FY2025",
    value: 12_000_000_000,
    status: "ready",
  });

  const basePdf = Buffer.from(
    buildSyntheticPdf(["BT (FY2025 IFRS revenue was US$ 1 billion.) Tj ET"], { compress: false }),
  ).toString("latin1");
  const updatedStream = "BT (FY2025 IFRS revenue was US$ 18 billion.) Tj ET";
  const incremental = Buffer.from(
    basePdf.replace(
      "%%EOF",
      `4 0 obj\n<< /Length ${updatedStream.length} >>\nstream\n${updatedStream}\nendstream\nendobj\n%%EOF`,
    ),
    "latin1",
  );
  const incRes = extractVerifiableDocumentIntake({
    title: "Incrementally Updated HKEX PDF",
    sourceKind: "hkex_pdf",
    docVersion: "inc-v2",
    authorized: true,
    pdfBytes: Uint8Array.from(incremental),
  });
  expect(incRes.candidates).toHaveLength(1);
  expect(incRes.candidates[0]).toMatchObject({
    metric: "revenue",
    period: "FY2025",
    value: 18_000_000_000,
    status: "ready",
  });
});

it("handles unclosed PDF delimiters without ReDoS and caps massive ToUnicode CMaps", () => {
  const startedAt = performance.now();
  const maliciousContent = "BT ".repeat(15_000);
  expect(extractTextFromPdfContentStream(maliciousContent, new Map())).toBe("");
  const maliciousObjPdf = Buffer.from(`%PDF-1.4\n${"1 0 obj ".repeat(10_000)}`, "latin1");
  expect(extractDigitalPdfPages(maliciousObjPdf)).toMatchObject({ ok: false });
  expect(performance.now() - startedAt).toBeLessThan(500);

  const rangeLine = "<0000> <0FFF> <0020>\n";
  const bigCmap = parseToUnicodeCmap(`beginbfrange\n${rangeLine.repeat(30)}\nendbfrange`);
  expect(bigCmap.size).toBeLessThanOrEqual(65_536);
});
