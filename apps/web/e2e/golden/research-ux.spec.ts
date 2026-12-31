import { expect, test } from "@playwright/test";
import { GOLDEN_ACTORS } from "../support/actors";
import { loginAsDemo } from "../support/demo-login";
import { untilShown } from "../support/page-takeover";

test("sample clarifies assumptions, time horizon and evidence on narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/sample/NVDA");
  await expect(page.getByText("3 年中性目标", { exact: true })).toBeVisible();
  await expect(page.getByText("毛利率守得住 70%", { exact: true })).toBeVisible();
  await expect(page.locator('a[href^="https://www.sec.gov/Archives/"]').first()).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/sample\/nvda$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("sign-up fits one screen and its field notes never move the layout", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 680 });
  await page.goto("/register");
  const submit = page.getByRole("button", { name: /创建独立空间/ });
  await expect(submit).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
    true,
  );
  const before = await submit.boundingBox();
  await page.getByLabel("设置密码", { exact: true }).fill("weak123");
  await page.getByLabel("确认密码", { exact: true }).fill("other");
  await expect(page.getByText("两次输入的密码不一致")).toBeVisible();
  expect((await submit.boundingBox())?.y).toBeCloseTo(before?.y ?? 0, 0);
});

test("login explains blocked submission and supports keyboard controls", async ({
  page,
  browserName,
}) => {
  const nextControl = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "进入工作台" });
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAccessibleDescription(/手机号/);
  const phone = page.getByLabel("手机号", { exact: true });
  await phone.fill("13");
  const clear = page.getByRole("button", { name: "清空手机号" });
  await expect(clear).toBeVisible();
  await phone.press(nextControl);
  await expect(clear).toBeFocused();
  await expect(phone).toHaveAccessibleDescription(/还差/);
  await page.keyboard.press("Enter");
  await expect(phone).toHaveValue("");
  await expect(phone).toBeFocused();
  const password = page.getByLabel("密码", { exact: true });
  await password.press(nextControl);
  await expect(page.getByRole("button", { name: "显示密码" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(password).toHaveAttribute("type", "text");
  await page.keyboard.press("Space");
  await expect(password).toHaveAttribute("type", "password");
});
test("a second factor stays with its account", async ({ page }) => {
  await page.route("**/api/auth/login", (r) =>
    r.fulfill({ status: 401, json: { error: "请输入验证码", code: "TOTP_REQUIRED" } }),
  );
  await page.goto("/login");
  const phone = page.getByLabel("手机号", { exact: true });
  await phone.fill("13800138000");
  await page.getByLabel("密码", { exact: true }).fill("placeholder");
  await page.getByRole("button", { name: "进入工作台" }).click();
  const code = page.locator("#login-totp");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("inputmode", "numeric");
  await page.getByRole("button", { name: "使用恢复码" }).click();
  await expect(code).toHaveAttribute("inputmode", "text");
  await code.fill("abc");
  await phone.fill("13900139000");
  await expect(code).toBeHidden();
  await expect(page.locator("form").getByRole("alert")).toBeHidden();
});

test("registration points to the field rejected by the server until edited", async ({ page }) => {
  await page.goto("/register");
  const invite = page.getByLabel("邀请码");
  const phone = page.getByLabel("手机号", { exact: true });
  await invite.fill("AAAA-BBBB-CCCC-DDDD");
  await phone.fill(GOLDEN_ACTORS.owner.phone);
  await page.getByLabel("设置密码", { exact: true }).fill(GOLDEN_ACTORS.owner.password);
  await page.getByLabel("确认密码", { exact: true }).fill(GOLDEN_ACTORS.owner.password);
  for (const [code, field] of [
    ["INVITE_INVALID", invite],
    ["PHONE_EXISTS", phone],
  ] as const) {
    await page.route(
      "**/api/auth/register",
      (r) =>
        r.fulfill({
          status: code === "PHONE_EXISTS" ? 409 : 403,
          json: { code, error: "请核对这一项" },
        }),
      { times: 1 },
    );
    await page.getByRole("button", { name: /创建独立空间/ }).click();
    await expect(field).toHaveAccessibleDescription("请核对这一项", { timeout: 2500 });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await invite.fill(`${await invite.inputValue()}A`);
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
  }
});

test("unavailable dossiers return 404 before the loading shell streams", async ({ page }) => {
  await loginAsDemo(page);
  for (const suffix of ["", "/present"]) {
    const response = await page.request.get(
      `/thesis/00000000-0000-4000-8000-000000000000${suffix}`,
    );
    expect(response.status(), response.url()).toBe(404);
  }
});

test("Escape keeps an unsubmitted note and new dossier in the current cockpit", async ({
  page,
}) => {
  await loginAsDemo(page);
  const note = page.getByRole("textbox", { name: "记一笔" });
  await untilShown(() => page.keyboard.press("ControlOrMeta+Shift+E"), note);
  await note.fill("未提交的反馈");
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Shift+E");
  await expect(note).toHaveValue("未提交的反馈", { timeout: 2000 });
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  const open = page.getByRole("button", { name: "新建标的" }).first();
  await open.click();
  const price = page.getByLabel("当前参考价", { exact: true });
  await price.fill("１２．５");
  await page.keyboard.press("Escape");
  await expect(price).toBeHidden();
  await open.click();
  await expect(price).toHaveValue("１２．５", { timeout: 2000 });
});

test("Escape keeps initial ledger cash without confirming the pledge", async ({ page }) => {
  await loginAsDemo(page);
  await page.route("**/api/portfolio/ledger", (r) => r.fulfill({ json: { accounts: [] } }));
  const open = page.getByText("实盘零杠杆账本");
  const cash = page.getByLabel("初始现金");
  await untilShown(() => open.click(), cash);
  await cash.fill("３，２００");
  await page.keyboard.press("Escape");
  await expect(cash).toBeHidden();
  await open.click();
  await expect(cash).toHaveValue("３，２００", { timeout: 2000 });
  await expect(page.getByRole("button", { name: "创建账本" })).toBeDisabled();
});

test("switching the model provider never carries over the previous key", async ({ page }) => {
  await loginAsDemo(page);
  await page.getByRole("button", { name: "工作台设置" }).click();
  await page.getByRole("button", { name: "投研引擎" }).click();
  await page.getByRole("button", { name: "接入" }).click();
  const key = page.getByLabel("API Key", { exact: true });
  await key.fill("key-for-the-first-provider");
  await page.getByRole("button", { name: "Claude", exact: true }).click();
  await expect(key).toHaveValue("");
});
