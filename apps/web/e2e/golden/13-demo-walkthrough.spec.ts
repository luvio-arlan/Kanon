import { expect, type Page, test } from "@playwright/test";
import { readDemoAccount } from "../support/fixtures";

const EMPTY_STATES = ["暂未导入核验文档", "尚未生成投研备忘录", "当前文档暂无候选条目"];

async function expectNoEmptyState(page: Page) {
  for (const text of EMPTY_STATES) await expect(page.getByText(text)).toHaveCount(0);
}

async function openStep(page: Page, thesisPath: string, step: number) {
  await page.goto(`${thesisPath}?step=${step}`);
  await expect(page.getByRole("button", { name: "打开投研 Agent" })).toBeVisible();
}

async function loginAsDemo(page: Page) {
  const demo = readDemoAccount();
  await page.goto("/login");
  await page.getByLabel("手机号").fill(demo.phone.replace(/^\+86/, ""));
  await page.getByPlaceholder("输入登录密码").fill(demo.password);
  await page.getByRole("button", { name: "进入工作台" }).click();
}

/** Steps 3–4 of the script: forensic evidence, document verification and Reverse-DCF. */
async function walkEvidenceAndValuation(page: Page, thesisPath: string) {
  await openStep(page, thesisPath, 3);
  await expect(page.getByText("FY2026 10-K 关键数字摘录")).toBeVisible();
  await expect(page.getByText("电话会：推理需求与供给约束")).toBeVisible();
  await expectNoEmptyState(page);
  await openStep(page, thesisPath, 4);
  await page.getByRole("tab", { name: "反向 DCF" }).click();
  await expect(page.getByText("反向折现现金流（Reverse DCF）")).toBeVisible();
}

/** Steps 5–6 of the script: IC Agent record, quarterly review, IC memo and the present view. */
async function walkIcAndMemo(page: Page, thesisPath: string) {
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  await expect(
    page.getByRole("dialog", { name: /投委会审计/ }).getByText("重新审计"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await openStep(page, thesisPath, 5);
  await page.getByText("季度复盘", { exact: true }).first().click();
  await expect(page.getByText("FY27 Q3").first()).toBeVisible();
  await page.getByText("投研备忘录", { exact: true }).first().click();
  await expect(page.getByText(/一页纸投研备忘录/)).toBeVisible();
  await expectNoEmptyState(page);
  await page.goto(`${thesisPath}/present`);
  await expect(page.getByText("核心预期差").first()).toBeVisible();
}

/** WP4 acceptance: after `pnpm demo:seed` on a clean DB, docs/demo/DEMO_SCRIPT.md runs end to end. */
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
