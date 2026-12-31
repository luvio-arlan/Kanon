import { SecSnapshotSchema } from "@kanon/core";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { CreateThesisResponseSchema, parseApiResponse } from "../support/contracts";

async function saveAnnuals(page: Page) {
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/api/sec/0700.HK") && r.request().method() === "PUT",
    ),
    page.getByRole("button", { name: "保存", exact: true }).click(),
  ]);
  expect(res.status()).toBe(200);
  expect(res.request().postDataJSON().valueBasis).toBe("native");
  expect(res.request().postDataJSON().expectedSnapshot).toMatchObject({
    source: "manual-verified",
    fetchedAt: expect.any(String),
  });
  const snapshot = SecSnapshotSchema.parse((await res.json()).snapshot);
  expect(snapshot.facts[0]?.valueFormatted).toBe("HK$100.0B");
  return snapshot.annuals;
}

async function checkCurrencyDrafts(page: Page) {
  const sheet = page.getByRole("dialog");
  const currency = sheet.getByRole("button", { name: "选择报表币种" });
  const revenue = sheet.getByLabel("营业收入（十亿）").first();
  const rate = sheet.getByLabel("对 USD 汇率");
  await currency.click();
  await page.getByRole("menuitem", { name: "EUR" }).click();
  await expect(rate).toHaveValue("");
  await expect(revenue).toHaveValue("");
  await revenue.fill("50");
  await expect(sheet.getByRole("button", { name: "保存", exact: true })).toBeDisabled();
  await rate.fill("1.1");
  await expect(sheet.getByRole("button", { name: "保存", exact: true })).toBeEnabled();
  await currency.click();
  await page.getByRole("menuitem", { name: "HKD" }).click();
  await expect(rate).toHaveValue("0.128");
  await expect(revenue).toHaveValue("１００");
}

async function seedLegacyYear(request: APIRequestContext) {
  const res = await request.post("/api/theses", {
    data: { ticker: "0700.HK", companyName: "港币测试", sectorTag: "软件", currentPrice: 100 },
  });
  const { thesis } = await parseApiResponse(res, CreateThesisResponseSchema, "create HK thesis");
  const legacy = await request.put("/api/sec/0700.HK", {
    data: {
      entityName: "港币测试",
      reportingCurrency: "HKD",
      fxToUsd: 0.128,
      annuals: [
        {
          fiscalYear: "FY2025",
          revenue: 12.8e9,
          grossMarginPct: 52.5,
          grossProfit: 6.72e9,
          netIncome: 0,
          freeCashFlow: null,
          operatingCashFlow: null,
          capex: null,
          dilutedEps: -0.16,
        },
      ],
    },
  });
  expect(legacy.status()).toBe(200);
  return thesis;
}

test("reviews a legacy HKD year and saves the reopened native draft byte-for-byte", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL required");
  const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.analyst);
  const { request } = context;
  const thesis = await seedLegacyYear(request);
  const page = await context.newPage();
  await page.goto(`/thesis/${thesis.id}?step=3`);
  const open = page.getByRole("button", { name: "全球/手动录入" });
  await open.click();
  await expect(page.getByText("旧版记录仅含折算值，请核对原币数值后保存")).toBeVisible();
  const nums = page.getByRole("dialog").locator('input[inputmode="decimal"]');
  await expect(nums.nth(2)).toHaveValue("");
  await expect(page.getByRole("button", { name: "保存", exact: true })).toBeDisabled();
  for (const [i, value] of ["１００", "52,5", "0", "", "9,300", "－１．２５"].entries())
    await nums.nth(i + 2).fill(value);
  await checkCurrencyDrafts(page);
  const first = await saveAnnuals(page);
  expect(first[0]).toMatchObject({
    revenue: 12.8e9,
    netIncome: 0,
    freeCashFlow: null,
    dilutedShares: 9.3e9,
    dilutedEps: -0.16,
    nativeValues: { revenue: 100e9, dilutedEps: -1.25 },
  });
  await open.click();
  await expect(nums.nth(2)).toHaveValue("100");
  expect(JSON.stringify(await saveAnnuals(page))).toBe(JSON.stringify(first));
  await context.close();
});
