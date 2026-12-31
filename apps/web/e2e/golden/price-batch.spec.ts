import { RefreshPricesResponseSchema } from "@kanon/core";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { CreateThesisResponseSchema, parseApiResponse } from "../support/contracts";

async function add(request: APIRequestContext, ticker: string, currentPrice: number) {
  const response = await request.post("/api/theses", {
    data: { ticker, currentPrice, companyName: ticker, sectorTag: "批量校准" },
  });
  return (await parseApiResponse(response, CreateThesisResponseSchema, `create ${ticker}`)).thesis;
}

async function verifyPrice(request: APIRequestContext, id: string, price: number) {
  const response = await request.get(`/api/theses/${id}`);
  const { thesis } = await parseApiResponse(response, CreateThesisResponseSchema, "verify anchor");
  expect(thesis.currentPrice).toBe(price);
  expect(thesis.priceHistory).toEqual([]);
}

test("price calibration previews the exact selection and skips a concurrent edit", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL required");
  const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.pm);
  const { request } = context;
  const a = await add(request, "CTAS", 143);
  const b = await add(request, "ELV", 155);
  const c = await add(request, "MSCI", 166);
  const page = await context.newPage();
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/market/refresh-prices")) writes.push(r.method());
  });
  await page.goto("/");
  const open = page.getByRole("button", { name: "批量校准参考价" });
  const panel = page.getByRole("dialog", { name: "批量校准参考价" });
  const row = (ticker: string) => panel.getByRole("button", { name: new RegExp(ticker) });
  await open.click();
  await expect(row("ELV")).toContainText("155");
  await expect(row("ELV")).toContainText("150");
  const ink = await panel.getByRole("heading").evaluate((title) => getComputedStyle(title).color);
  await expect(panel).toHaveCSS("color", ink);
  await expect(panel.getByText("ELV", { exact: true })).toHaveCSS("color", ink, { timeout: 2000 });
  await row("ELV").click();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await open.click();
  await expect(row("ELV")).toHaveAttribute("aria-pressed", "false");
  expect(writes).toEqual([]);
  await row("CTAS").click();
  await row("ELV").click();
  const change = await request.patch(`/api/theses/${a.id}`, {
    data: { step: "price_anchor", currentPrice: 172, expectedUpdatedAt: a.updatedAt },
  });
  expect(change.status()).toBe(200);
  const response = page.waitForResponse((r) => r.url().endsWith("/api/market/refresh-prices"));
  await panel.getByRole("button", { name: "采用 2 个报价" }).click();
  const data = RefreshPricesResponseSchema.parse(await (await response).json());
  await expect(panel).toBeHidden();
  expect(writes).toEqual(["POST"]);
  expect(data.skippedTickers).toEqual(["CTAS"]);
  expect(data.updatedCount).toBe(1);
  await verifyPrice(request, a.id, 172);
  await verifyPrice(request, b.id, 150);
  await verifyPrice(request, c.id, 166);
  await context.close();
});
