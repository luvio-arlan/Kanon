import { expect, type Page, test } from "@playwright/test";
import { agentDock, checkAuditEvidence } from "../support/agent-dock";
import { loginAsDemo } from "../support/demo-login";
import { headingsShown, openWithLateChunks, untilShown } from "../support/page-takeover";
import { openStep, walkFalsificationGate } from "../support/thesis-steps";

const EMPTY_STATES = ["暂未导入核验文档", "尚未生成投研备忘录", "当前文档暂无候选条目"];

async function expectNoEmptyState(page: Page) {
  for (const text of EMPTY_STATES) await expect(page.getByText(text)).toHaveCount(0);
}

async function walkEvidenceAndValuation(page: Page, thesisPath: string) {
  await openStep(page, thesisPath, 3);
  await expect(page.getByText("FY2026 10-K 关键数字摘录")).toBeVisible();
  await expect(page.getByText("CFO 说明：承诺与担保")).toBeVisible();
  await expectNoEmptyState(page);
  await openStep(page, thesisPath, 4);
  await page.getByRole("tab", { name: "反向 DCF" }).click();
  await expect(page.getByText("反向折现现金流（Reverse DCF）")).toBeVisible();
  const comparison = page.getByRole("table", { name: "每股收益复合增速" });
  await expect(comparison.getByRole("row")).toHaveCount(4);
  await expect(comparison.getByText("中性假设")).toBeVisible();
}

async function walkIcAndMemo(page: Page, thesisPath: string) {
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  await expect(agentDock(page).getByText("重新审计")).toBeVisible();
  const question = page.getByLabel("投委会质询问题");
  await question.fill("现价隐含的核心假设是什么？");
  await question.press("Enter");
  const citation = page.locator("summary").filter({ hasText: "NVDA 三情景估值" });
  await citation.click();
  await expect(citation.locator("..").getByText(/悲观目标/)).toBeVisible();
  await page.keyboard.press("Escape");
  await openStep(page, thesisPath, 5);
  await page.getByText("季度复盘", { exact: true }).first().click();
  await expect(page.getByText("FY27 Q3").first()).toBeVisible();
  await page.getByText("投研备忘录", { exact: true }).first().click();
  await expect(page.getByText(/一页纸投研备忘录/)).toBeVisible();
  await expectNoEmptyState(page);
  await page.goto(`${thesisPath}/present?slide=3`);
  await expect(page.getByRole("status").filter({ hasText: "3 / 6" })).toBeVisible();
  const first = page.getByRole("button", { name: /1. 综合结论/ });
  await first.focus();
  await first.press("Space");
  await expect(page).toHaveURL(/slide=1$/);
  await expect(page.getByText("核心预期差").first()).toBeVisible();
}

test.describe
  .serial("13 · Demo walkthrough (pnpm demo:seed)", () => {
    test("walks the NVDA demo line without empty states", async ({ page }) => {
      await loginAsDemo(page);
      const cards = page.getByRole("region", { name: "跟踪标的列表" });
      await expect(cards.getByText("5/5")).toHaveCount(3);
      await cards.getByRole("link", { name: "英伟达" }).click();
      await expect(page).toHaveURL(/\/thesis\/thesis-nvda-/);
      const thesisPath = new URL(page.url()).pathname;
      await expect(page.getByText("预期差与逆向推演")).toBeVisible();
      await walkEvidenceAndValuation(page, thesisPath);
      await walkIcAndMemo(page, thesisPath);
      await walkFalsificationGate(page, thesisPath);
    });

    test("opens the discipline inbox and the zero-leverage ledger with seeded records", async ({
      page,
    }) => {
      await loginAsDemo(page);
      await page.getByRole("button", { name: /研究收件箱/ }).click();
      const inbox = page.getByRole("dialog", { name: "研究收件箱" });
      await expect(inbox.getByText(/IRR 区间/).first()).toBeVisible();
      await expect(inbox.getByRole("button", { name: "忽略" }).first()).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByText("实盘零杠杆账本").click();
      const ledger = page.getByRole("dialog", { name: "账本" });
      await expect(ledger.getByText("演示账户")).toBeVisible();
      await expect(ledger.getByText(/买入 NVDA/)).toBeVisible();
    });
  });

test("supports IC audit fullscreen toggle, clean audit progress, and history run deletion", async ({
  page,
}) => {
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  const dock = agentDock(page);
  await expect(dock.getByText("重新审计")).toBeVisible();
  await dock.getByRole("button", { name: "全屏展开" }).click();
  const dialog = page.getByRole("dialog", { name: /投研 Agent/ });
  await expect(dialog.getByRole("button", { name: "还原视图" })).toBeVisible();
  await expect.poll(async () => (await dialog.boundingBox())?.width ?? 0).toBeGreaterThan(1100);
  await dialog.getByRole("button", { name: "还原视图" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await dock.boundingBox())?.width ?? 0).toBeLessThanOrEqual(440);
  await dock.getByRole("button", { name: "重新审计" }).click();
  await expect(dock.getByText("2 条")).toBeVisible({ timeout: 15_000 });
  await checkAuditEvidence(dock);
  await dock.getByRole("button", { name: /2 条/ }).click();
  await dock.getByRole("button", { name: "删除该条审计记录" }).nth(1).click();
  await dock.getByRole("button", { name: "确认删除" }).click();
  await expect(dock.getByText("1 条")).toBeVisible();
});

async function markBackupStale(page: Page) {
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      (k) => k.startsWith("kanon-draft:") && k.includes(":step1:"),
    );
    if (!key) throw new Error("Missing draft");
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(key, JSON.stringify({ ...saved, baseVersion: "stale" }));
  });
}

test("restores the latest local edit after a failed manual save and reload", async ({ page }) => {
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  const notes = page.getByLabel("补充研判");
  const initial = await notes.inputValue();
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/theses/**", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await promise;
    await route.fulfill({ status: 503, json: { error: "offline" } });
  });
  const started = page.waitForRequest((r) => r.method() === "PATCH");
  await notes.fill("第一版");
  await notes.press("Control+s");
  await started;
  const failed = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.status() === 503,
  );
  await notes.fill("离线草稿应保留");
  await notes.press("Control+s");
  resolve();
  await failed;
  await page.reload();
  await expect(notes).toHaveValue("离线草稿应保留");
  const url = page.url();
  await page.goto("/");
  await markBackupStale(page);
  await page.goto(url);
  const restore = page.getByRole("button", { name: "用旧草稿覆盖" });
  await expect(restore).toBeVisible();
  await expect(notes).toHaveValue(initial);
  await restore.click();
  await expect(notes).toHaveValue("离线草稿应保留");
  await page.goto("/");
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      (k) => k.startsWith("kanon-draft:") && k.includes(":step1:"),
    );
    if (!key) throw new Error("Missing account-scoped backup");
    localStorage.setItem(`${key.split(":step1:")[0]}:step1`, localStorage.getItem(key) ?? "");
    localStorage.removeItem(key);
  });
  await page.goto(url);
  await expect(notes).toHaveValue(initial);
  await expect(notes).not.toHaveValue("离线草稿应保留");
});

test("saves the profile from settings as a single JSON object", async ({ page }) => {
  await loginAsDemo(page);
  await page.getByRole("button", { name: "工作台设置" }).click();
  await page.getByText("账号安全", { exact: true }).click();
  await page.getByPlaceholder("输入称呼").fill("研究员甲");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/auth/profile") && r.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "保存", exact: true }).first().click();
  expect((await response).status()).toBe(200);
  await expect(page.getByText("已更新研究员称呼")).toBeVisible();
});

test("never rebases a conflicting draft without explicit approval", async ({ page }) => {
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  const notes = page.getByLabel("补充研判");
  await expect(notes).toBeVisible();
  const url = `/api/theses/${new URL(page.url()).pathname.split("/").at(-1)}`;
  const remoteVersion = "2099-01-01T00:00:00.000Z";
  const versions: string[] = [];
  await page.route(`**${url}`, async (route) => {
    if (route.request().method() === "PATCH") {
      versions.push(route.request().postDataJSON().expectedUpdatedAt);
      return route.fulfill({ status: 409, json: { error: "版本不一致" } });
    }
    try {
      const response = await route.fetch();
      const json = await response.json();
      json.thesis.updatedAt = remoteVersion;
      await route.fulfill({ response, json });
    } catch {
      await route.abort().catch(() => undefined);
    }
  });
  await notes.fill("冲突期间保留本地版本");
  await notes.press("Control+s");
  const overwrite = page.getByRole("button", { name: "用本地覆盖" });
  await expect(overwrite).toBeVisible();
  await page.waitForRequest((r) => r.method() === "PATCH", { timeout: 750 }).catch(() => undefined);
  expect(versions).toHaveLength(1);
  await overwrite.click();
  await expect.poll(() => versions[1]).toBe(remoteVersion);
});

test("renders valuation scenarios before hydration and never wipes them", async ({
  page,
  browser,
}) => {
  await loginAsDemo(page);
  const link = page.getByRole("link", { name: "英伟达" });
  await expect(link).toBeVisible();
  const path = (await link.getAttribute("href"))?.split("?")[0];
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
  });
  try {
    const reader = await context.newPage();
    let blocked = 0;
    await reader.route("**/_next/static/**/*.js*", (route) => {
      blocked += 1;
      return route.abort();
    });
    await reader.goto(new URL(`${path}?step=4`, page.url()).href);
    expect(blocked).toBeGreaterThan(0);
    const scenario = reader.getByText(/^悲观 · /).first();
    await expect(scenario).toBeVisible();
    expect(await scenario.evaluate((el) => el.checkVisibility({ opacityProperty: true }))).toBe(
      true,
    );
  } finally {
    await context.close();
  }
  await openWithLateChunks(page, `${path}?step=4`);
  const sotp = page.getByRole("button", { name: /SOTP/ });
  await untilShown(
    () => sotp.click(),
    page.locator('[aria-pressed="true"]').filter({ hasText: "SOTP" }),
  );
  expect(await headingsShown(page)).toHaveLength(1);
});
