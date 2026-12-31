import { CreateThesisResponseSchema } from "@kanon/core";
import { expect, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { parseApiResponse } from "../support/contracts";

const UNSET = "尚未设定三情景";

test("a dossier without scenarios shows no target, odds or entry price on any page", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL required");
  const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.pm);
  const created = await context.request.post("/api/theses", {
    data: { ticker: "ASML", companyName: "阿斯麦", sectorTag: "光刻机", currentPrice: 1400 },
  });
  const { thesis } = await parseApiResponse(created, CreateThesisResponseSchema, "create ASML");
  const page = await context.newPage();
  await page.goto(`/thesis/${thesis.id}?step=1`);
  const sidebar = page.locator("aside").first();
  await expect(sidebar).toContainText(UNSET);
  await expect(sidebar).not.toContainText(/(?:安全|年化)买点/);
  await sidebar.getByRole("button", { name: "去设定" }).click();
  await expect(page).toHaveURL(/step=4/);
  await expect(page.getByRole("main")).toContainText(UNSET);
  await expect(page.getByTestId("kanon-scenario-base-target")).toHaveCount(0);

  const verdicts = thesis.hypotheses.slice(0, 1).map((h) => ({
    hypothesisId: h.id,
    title: h.title,
    verdict: "unchanged",
    evidence: "订单不变",
  }));
  const reviewed = await context.request.post(`/api/theses/${thesis.id}/reviews`, {
    data: { quarterLabel: "FY26 Q1", summary: "订单能见度延长", hypothesisVerdicts: verdicts },
  });
  expect(reviewed.status()).toBe(201);
  await page.goto(`/thesis/${thesis.id}?step=5`);
  await page.getByRole("tab", { name: /季度复盘/ }).click();
  await expect(page.getByText(/复盘现价/)).toContainText(`当期目标 —（${UNSET}）`);
  await context.close();
});
