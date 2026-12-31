import { expect, test } from "@playwright/test";
import { loginAsDemo } from "../support/demo-login";

test("scopes shortcut help to the active workspace and protects text input", async ({ page }) => {
  await loginAsDemo(page);
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  await page.keyboard.press("Shift+?");
  const help = page.getByRole("dialog", { name: "键盘快捷键" });
  await expect(help).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await page.keyboard.press("/");
  await page.keyboard.type("?");
  await expect(help).toBeHidden();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "横向赔率矩阵" }).click();
  const table = page.getByRole("table", { name: "标的估值对比" });
  await expect(table).toBeVisible();
  await table.getByRole("button", { name: "安全边际" }).click();
  await page.getByRole("heading", { level: 1 }).first().click();
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  const selected = table.getByRole("row").nth(2);
  await expect(selected).toHaveAttribute("aria-selected", "true");
  const path = await selected.getByRole("link").first().getAttribute("href");
  if (!path) throw new Error("missing path");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(path);
  await page.getByRole("button", { name: "打开投研 Agent" }).waitFor();
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  await page.keyboard.press("Shift+?");
  await expect(help.getByText("切换研究步骤")).toBeVisible();
});

test("shows a recent command without duplicate or stale results", async ({ page }) => {
  await loginAsDemo(page);
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  await page.keyboard.press("Meta+k");
  const command = page.getByRole("dialog");
  await command.getByRole("option", { name: /切换至.*色/ }).click();
  await expect(command).toBeHidden();
  await page.keyboard.press("Meta+k");
  await expect(command.getByText("最近使用")).toBeVisible();
  await expect(command.getByRole("option", { name: /切换至.*色/ })).toHaveCount(1);
  await command.getByRole("button", { name: "键盘快捷键" }).click();
  const help = page.getByRole("dialog", { name: "键盘快捷键" });
  await help.getByRole("button", { name: "清空最近使用" }).click();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await page.keyboard.press("Meta+k");
  await expect(command).toBeVisible();
  await expect(command.getByText("最近使用")).toHaveCount(0);
});

test("the cockpit buy-zone tile opens exactly the counted set even with an existing search", async ({
  page,
}) => {
  await loginAsDemo(page);
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  await page.keyboard.press("/");
  await page.keyboard.type("MU");
  const tile = page.getByRole("button", { name: /买点内.*只看买点内标的/ });
  const key = await tile.getAttribute("aria-label");
  const count = Number(key?.match(/\d+/)?.[0]);
  expect(count).toBeGreaterThan(0);
  await tile.click();
  await expect(page).toHaveURL(/filter=hurdle/);
  await expect(
    page.getByRole("region", { name: "跟踪标的列表" }).getByRole("listitem"),
  ).toHaveCount(count);
});
test("price provenance is operable and never overwrites the saved reference", async ({ page }) => {
  await loginAsDemo(page);
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  const price = page.getByRole("button", { name: "查看 NVDA 估值用价" });
  await price.click();
  const context = page.getByRole("dialog", { name: "NVDA · 估值用价" });
  await expect(context).toBeVisible();
  await expect(context.getByText("档案参考价", { exact: true })).toBeVisible();
  await expect(context.getByText("行情来源")).toBeVisible();
  await expect(context.getByText("抓取时间")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(context).toBeHidden();
  await expect(price).toBeFocused();
});
