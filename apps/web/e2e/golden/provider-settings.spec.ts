import { expect, type Page, test } from "@playwright/test";
import { loginAsDemo } from "../support/demo-login";

async function openMarketSettings(page: Page) {
  await page.getByRole("button", { name: "工作台设置" }).click();
  await page.getByRole("button", { name: "行情接口" }).click();
  await page.getByRole("button", { name: "接入" }).click();
  const key = page.getByLabel("API Key", { exact: true });
  const save = page.getByRole("button", { name: "保存", exact: true });
  return { key, save };
}

test("switching a quote provider clears its key and rejects a mismatched test response", async ({
  page,
}) => {
  await loginAsDemo(page);
  const requests: string[] = [];
  await page.route("**/api/market/provider-test", async (route) => {
    requests.push(route.request().postDataJSON().provider);
    await route.fulfill({
      json: {
        ok: true,
        provider: "yahoo",
        tier: "free",
        latencyMs: 30,
        quote: null,
        message: "fallback",
      },
    });
  });
  const { key, save } = await openMarketSettings(page);
  await key.fill("test-first");
  await page.getByRole("button", { name: "Financial Modeling Prep" }).click();
  await expect(key).toHaveValue("", { timeout: 2500 });
  await expect(save).toBeDisabled();
  await key.fill("test-next");
  await save.click();
  await expect(page.getByText("返回的行情源与选择不符，未保存")).toBeVisible();
  await expect(key).toHaveValue("test-next");
  expect(requests).toEqual(["fmp"]);
  await page.getByRole("button", { name: "Finnhub" }).click();
  await expect(key).toHaveValue("");
  await expect(page.getByText("返回的行情源与选择不符，未保存")).toBeHidden();
});

test("a superseded quote connection cannot replace the selected provider during verification", async ({
  page,
}) => {
  await loginAsDemo(page);
  const reply = await page.request.get("/api/market/quotes?tickers=MU");
  const snapshot = await reply.json();
  const quote = snapshot.quotes.MU;
  if (!quote) throw new Error("missing MU test quote");
  await page.route("**/api/market/quotes?*", (route) => route.fulfill({ json: snapshot }));
  const checking = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route("**/api/market/provider-test", async (route) => {
    const provider = route.request().postDataJSON().provider;
    if (provider === "finnhub") {
      checking.resolve();
      await release.promise;
    }
    await route.fulfill({
      json: {
        ok: true,
        provider,
        tier: "paid",
        latencyMs: 10,
        message: "OK",
        quote: { ...quote, source: provider, tier: "paid" },
      },
    });
  });
  const { key, save } = await openMarketSettings(page);
  const other = page.getByRole("button", { name: "Financial Modeling Prep" });
  await key.fill("test-first");
  await save.click();
  await checking.promise;
  try {
    await other.click();
    await expect(key).toHaveValue("");
    await key.fill("test-next");
    await save.click();
    await expect(page.getByRole("button", { name: "更换" })).toBeVisible();
  } finally {
    release.resolve();
  }
  await page.getByRole("button", { name: "更换" }).click();
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await expect(key).toHaveValue("test-next");
  await page.getByRole("button", { name: "恢复默认", exact: true }).click();
  await page.getByRole("button", { name: "接入" }).click();
  await expect(key).toHaveValue("");
});
