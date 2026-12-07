import { BacktestRunSchema } from "@kanon/core";
import { expect, type Page, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";

async function runAndWait(page: Page) {
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/api/lab/backtests") && r.request().method() === "POST",
    ),
    page.getByRole("button", { name: "运行回测" }).click(),
  ]);
  expect(res.status()).toBe(201);
  return BacktestRunSchema.parse(await res.json());
}

const trialsValue = (page: Page) => page.getByText("试验次数", { exact: true }).locator("..");

test.describe
  .serial("14 · Strategy Lab (策略实验室)", () => {
    test("runs a costed zero-leverage backtest, counts trials per experiment and shows the honesty panel", async ({
      browser,
      baseURL,
    }) => {
      if (!baseURL) throw new Error("baseURL required");
      const owner = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
      const page = await owner.context.newPage();

      await page.goto("/");
      await page.getByRole("button", { name: "策略实验室" }).click();
      await expect(page).toHaveURL(/\/lab$/);
      await expect(page.getByRole("heading", { name: "策略实验室" })).toBeVisible();
      await expect(page.getByText("配置策略后运行回测")).toBeVisible();

      await page.getByLabel("标的").fill("ko");
      const first = await runAndWait(page);
      expect(first.config).not.toHaveProperty("leverage");
      expect(first.result.honesty.experimentTrials).toBe(25);
      await expect(page.getByRole("heading", { name: "诚实面板" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "净值曲线" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "成本拆解" })).toBeVisible();
      await expect(trialsValue(page)).toContainText("25");
      await expect(page.getByText(/2× 杠杆镜像/)).toBeVisible();

      const second = await runAndWait(page);
      expect(second.experimentId).toBe(first.experimentId);
      await expect(trialsValue(page)).toContainText("50");

      await page.getByRole("button", { name: "新实验" }).click();
      const third = await runAndWait(page);
      expect(third.experimentId).not.toBe(first.experimentId);
      await expect(trialsValue(page)).toContainText("25");

      await page.getByRole("tab", { name: "估值区间" }).click();
      await expect(page.getByLabel("低估线")).toBeVisible();
      // Zero leverage: a weight above 100% never leaves the browser.
      let posted = false;
      page.on("request", (req) => {
        if (req.url().endsWith("/api/lab/backtests") && req.method() === "POST") posted = true;
      });
      await page.getByLabel("最高仓位").fill("150");
      await page.getByRole("button", { name: "运行回测" }).click();
      await expect(page.locator("aside p.text-status-fail")).toContainText("100");
      expect(posted).toBe(false);

      await owner.context.close();
    });
  });
