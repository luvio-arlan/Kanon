import {
  AgentAskResponseSchema,
  type FilingRedlineResponse,
  FilingRedlineResponseSchema,
} from "@kanon/core";
import { type BrowserContext, expect, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { parseApiResponse } from "../support/contracts";
import { readSharedState } from "../support/fixtures";

async function checkAnswer(
  context: BrowserContext,
  thesisId: string,
  redline: FilingRedlineResponse,
) {
  const answerRes = await context.request.post("/api/ai/agent/ask", {
    data: { thesisId, question: "最新 10-K/Q 新增风险措辞是什么？" },
  });
  expect(answerRes.status()).toBe(200);
  const answer = await parseApiResponse(
    answerRes,
    AgentAskResponseSchema,
    "paired filing evidence",
  );
  expect(answer.engine).toBe("grounded-local");
  expect(answer.answer).toMatch(/export control/i);
  expect(answer.evidence).toHaveLength(2);
  for (const doc of [redline.current, redline.previous]) {
    expect(doc).not.toBeNull();
    const excerpt = answer.evidence?.find((e) => e.text.includes(doc?.accession ?? ""));
    expect(excerpt?.citation).toContain(doc?.filedAt);
    expect(excerpt?.url).toMatch(/^https:\/\/www\.sec\.gov\/Archives\//);
  }
}

test.describe
  .serial("04 · Filing Cross-Period Redline (Item 1A & MD&A)", () => {
    test("computes FY2025 vs FY2024 10-K redline and detects added export control risk", async ({
      browser,
      baseURL,
    }) => {
      if (!baseURL) throw new Error("baseURL required");
      const thesisId = readSharedState().nvdaThesisId;
      if (!thesisId) throw new Error("Missing nvdaThesisId from chapter 02");

      const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
      await expect
        .poll(
          async () => {
            const res = await context.request.get("/api/sec/NVDA/redline?section=risk_factors");
            if (res.status() !== 200) return "pending";
            const body = await parseApiResponse(
              res,
              FilingRedlineResponseSchema,
              "GET /api/sec/NVDA/redline",
            );
            return body.status;
          },
          { timeout: 15_000, intervals: [300, 600, 1000] },
        )
        .toBe("ready");

      const readyRes = await context.request.get("/api/sec/NVDA/redline?section=risk_factors");
      const redline = await parseApiResponse(
        readyRes,
        FilingRedlineResponseSchema,
        "GET /api/sec/NVDA/redline ready",
      );
      expect(redline.current?.form).toBe("10-K");
      expect(redline.previous?.form).toBe("10-K");
      expect(redline.changes.some((c) => c.kind === "added_risk")).toBe(true);
      expect(
        redline.changes.some((c) => c.tokens.some((t) => /export control/i.test(t.text))),
      ).toBe(true);

      await checkAnswer(context, thesisId, redline);
      await context.close();
    });
  });
