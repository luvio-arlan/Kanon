import { expect, test } from "@playwright/test";
import { loginAsDemo } from "../support/demo-login";

const response = {
  ticker: "FSTX",
  companyName: "First",
  currentPrice: 42.51,
  priceSource: "fmp",
  latestEps: 3.25,
  secYearsCovered: 3,
  secCached: true,
  notice: "第一家公司行情已返回",
};

test("never transfers a price, company, or derived EPS to a different ticker with missing data", async ({
  page,
}) => {
  await loginAsDemo(page);
  await page.route("**/api/market/bootstrap?*", (r) =>
    r.fulfill({
      json: r.request().url().endsWith("FSTX")
        ? response
        : {
            ...response,
            ticker: "NXTQ",
            companyName: "Next",
            currentPrice: null,
            priceSource: "none",
            latestEps: null,
            notice: "无可用报价",
          },
    }),
  );
  await page.getByRole("button", { name: "新建标的" }).first().click();
  const ticker = page.getByLabel("股票代码");
  const price = page.getByLabel("当前参考价", { exact: true });
  const name = page.getByLabel("公司名称", { exact: true });
  await ticker.fill("FSTX");
  await ticker.blur();
  await expect(price).toHaveValue("42.51");
  await expect(name).toHaveValue("First");
  await ticker.fill("NXTQ");
  await expect(price).toHaveValue("");
  await expect(name).toHaveValue("");
  await ticker.blur();
  await expect(name).toHaveValue("Next");
  await expect(page.getByRole("button", { name: "创建并开始研究" })).toBeDisabled();
  await price.fill("99");
  let payload: Record<string, unknown> = {};
  await page.route("**/api/theses", async (route) => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 409, json: { error: "模拟创建冲突" } });
  });
  await page.getByRole("button", { name: "创建并开始研究" }).click();
  await expect.poll(() => payload.ticker).toBe("NXTQ");
  expect(payload.currentPrice).toBe(99);
  expect(payload).not.toHaveProperty("latestSecEps");
});

test("a late quote cannot overwrite a reference price or company typed while it was loading", async ({
  page,
}) => {
  await loginAsDemo(page);
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/market/bootstrap?*", async (r) => {
    await promise;
    await r.fulfill({ json: response });
  });
  await page.getByRole("button", { name: "新建标的" }).first().click();
  const ticker = page.getByLabel("股票代码");
  const price = page.getByLabel("当前参考价", { exact: true });
  const name = page.getByLabel("公司名称", { exact: true });
  await ticker.fill("FSTX");
  await ticker.blur();
  await price.fill("33.22");
  await name.fill("我的公司名");
  resolve();
  await expect(page.getByText(/第一家公司行情已返回/)).toBeVisible();
  await expect(price).toHaveValue("33.22");
  await expect(name).toHaveValue("我的公司名");
});
