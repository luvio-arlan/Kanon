import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { CreateThesisResponseSchema, parseApiResponse } from "../support/contracts";

async function createPricedDossier(request: APIRequestContext) {
  const created = await request.post("/api/theses", {
    data: { ticker: "MU", companyName: "美光科技", sectorTag: "存储芯片", currentPrice: 420 },
  });
  const { thesis } = await parseApiResponse(created, CreateThesisResponseSchema, "create MU");
  const edit = await request.patch(`/api/theses/${thesis.id}`, {
    data: {
      step: "valuation",
      valuationInput: {
        currentPrice: 420,
        horizonYears: 3,
        bear: { eps: 15, peMultiple: 20, probability: 0.25 },
        base: { eps: 24, peMultiple: 25, probability: 0.5 },
        bull: { eps: 30, peMultiple: 30, probability: 0.25 },
      },
    },
  });
  expect(edit.status()).toBe(200);
  return `/thesis/${thesis.id}`;
}

async function delayPostMarketQuote(page: Page) {
  const hold = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<void>();
  await page.route("**/api/market/quotes?*", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    const base = data.quotes.MU;
    if (!base) throw new Error("missing MU test quote");
    data.quotes.MU = {
      ...base,
      sessionState: "POST",
      regularPrice: 150,
      postMarketPrice: 152.75,
      effectivePrice: 152.75,
      asOf: "2026-12-30T22:15:00.000Z",
      timeBasis: "market",
      retrievedAt: "2026-12-30T22:16:00.000Z",
    };
    ready.resolve();
    await hold.promise;
    await route.fulfill({ response, json: data });
  });
  return { ready: ready.promise, release: () => hold.resolve() };
}

test("a late quote keeps the valuation input steady and changes its basis only after adoption", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL required");
  const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.pm);
  const path = await createPricedDossier(context.request);
  const page = await context.newPage();
  const gate = await delayPostMarketQuote(page);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "PATCH" && r.url().includes("/api/theses/")) writes.push(r.method());
  });
  await page.goto(`${path}?step=4`);
  const input = page.getByLabel("当前参考价", { exact: true });
  await expect(input).toBeVisible();
  await gate.ready;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(input).toHaveValue("420");
  const before = await input.boundingBox();
  gate.release();
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  const anchor = page.getByRole("region", { name: "估值锚" });
  await expect(anchor).toContainText("152.75");
  await expect(input).toHaveValue("420");
  expect(writes).toEqual([]);
  const after = await input.boundingBox();
  if (!before || !after) throw new Error("reference input vanished");
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  await expect(anchor).toContainText("盘后价");
  await expect(anchor).toContainText("— 待重估");
  const sync = page.getByRole("button", { name: /采用盘后价.*152\.75/ });
  await expect(sync).toHaveAccessibleDescription(/报价时间.*2026.*UTC/);
  const save = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.url().includes("/api/theses/"),
  );
  await sync.click();
  await expect(input).toHaveValue("152.75");
  await expect(sync).toBeHidden();
  expect((await save).ok()).toBe(true);
  await page.reload();
  await expect(input).toHaveValue("152.75");
  await expect(anchor).toContainText("— 下行未定义");
  await context.close();
});
