import { type BrowserContext, expect, type Page } from "@playwright/test";
import { readDemoAccount } from "./fixtures";

let session: Awaited<ReturnType<BrowserContext["cookies"]>> = [];

export async function loginAsDemo(page: Page) {
  if (session.length) {
    await page.context().addCookies(session);
    await page.goto("/");
  } else {
    const demo = readDemoAccount();
    await page.goto("/login");
    await page.getByLabel("手机号").fill(demo.phone.replace(/^\+86/, ""));
    await page.getByPlaceholder("输入登录密码").fill(demo.password);
    await page.getByRole("button", { name: "进入工作台" }).click();
  }
  await expect(page.getByRole("region", { name: "跟踪标的列表" })).toBeVisible();
  session = (await page.context().cookies()).filter((cookie) => cookie.name === "kanon_session");
}
