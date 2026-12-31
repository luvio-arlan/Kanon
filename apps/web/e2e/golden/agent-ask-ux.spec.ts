import { expect, type Page, test } from "@playwright/test";
import { agentDock } from "../support/agent-dock";
import { loginAsDemo } from "../support/demo-login";

const QUICK_PROMPT = "若毛利率下滑 3pct 对买点的影响？";
const UNVERIFIED_SENTENCE =
  "无法从现有证据测算毛利率下滑3pct对安全买点的影响，也无法推断管理层是否会调整定价或成本结构。";

const MOCK_ASK_RESPONSE = {
  engine: "vercel-ai-sdk",
  answer: `${UNVERIFIED_SENTENCE}\n\n原因：现有估值资料仅披露三情景目标价与 15% 年化安全买点，未提供毛利率对自由现金流与目标价的传导假设。`,
  priceEvidence: {
    currentPrice: 125,
    referencePrice: 120,
    currency: "USD",
    source: "fmp",
    label: "盘后价",
    quoteAsOf: "2026-12-30T22:15:00Z",
    retrievedAt: "2026-12-30T22:16:00Z",
  },
  citations: ["NVDA 三情景估值与 Reverse-DCF"],
  evidence: [
    {
      citation: "NVDA 三情景估值与 Reverse-DCF",
      text: "英伟达 (NVDA) 悲观目标 $342.6，中性目标 $679.6，乐观目标 $1088.1，15% 年化安全买点 $337.9。",
    },
  ],
  groundingReport: {
    totalClaims: 1,
    verifiedClaims: 0,
    unverifiedClaims: 1,
    groundingRatePct: 0,
    results: [
      {
        text: UNVERIFIED_SENTENCE,
        citations: ["NVDA 三情景估值与 Reverse-DCF"],
        status: "unverified",
        issues: [
          "引用与论述不相关",
          "引用与论述不相关",
          "数值「3pct」未在引用原文或匹配概念事实中核验通过",
        ],
      },
    ],
  },
};

async function openDossierAgent(page: Page, name: string | RegExp = "英伟达") {
  await loginAsDemo(page);
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  return agentDock(page);
}

test("stages recommended IC prompt without auto-submitting and shows glass verification hover card", async ({
  page,
}) => {
  const askRequests: string[] = [];
  await page.route("**/api/ai/agent/ask", async (route) => {
    const body = route.request().postDataJSON() as { question?: string };
    askRequests.push(body.question ?? "");
    await route.fulfill({ status: 200, json: MOCK_ASK_RESPONSE });
  });

  const dock = await openDossierAgent(page);
  const chip = dock.getByRole("button", { name: QUICK_PROMPT });
  const input = dock.getByLabel("投委会质询问题");
  await chip.click();
  await expect(input).toHaveValue(QUICK_PROMPT);
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page
    .waitForRequest((r) => r.url().includes("/api/ai/agent/ask"), { timeout: 400 })
    .catch(() => undefined);
  expect(askRequests).toHaveLength(0);

  await dock.getByRole("button", { name: "质询", exact: true }).click();
  await expect.poll(() => askRequests).toEqual([QUICK_PROMPT]);

  const price = dock.getByRole("button", { name: "查看本次问答用价" });
  await expect(price).toContainText("盘后价");
  await price.click();
  const details = page.getByRole("dialog", { name: "本次问答用价" });
  await expect(details.getByText("档案参考价")).toBeVisible();
  await expect(details.getByText("抓取时间")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(price).toBeFocused();
  const unverified = dock.getByText(UNVERIFIED_SENTENCE);
  await expect(unverified).toBeVisible();
  await dock.getByRole("heading", { name: "投研 Agent", exact: true }).hover();
  await unverified.hover();
  const card = page.locator(".kanon-glass-card").filter({ hasText: "原文核验提示" });
  await expect(card).toBeVisible();
  await expect(card.getByText("原文核验提示")).toBeVisible();
  await expect(card.getByText("2 项")).toBeVisible();
  await expect(card.getByText("引用与论述不相关")).toHaveCount(1);
  await expect(card.getByText("数值「3pct」未在引用原文或匹配概念事实中核验通过")).toBeVisible();
  const backdrop = await card.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(backdrop).toContain("blur");
});

test("lets the researcher restore a draft displaced by a suggested prompt", async ({ page }) => {
  const dock = await openDossierAgent(page);
  const input = dock.getByLabel("投委会质询问题");
  await input.fill("管理层在原文中如何解释这一变化？");
  await dock.getByRole("button", { name: QUICK_PROMPT }).click();
  await expect(input).toHaveValue(QUICK_PROMPT);
  await dock.getByRole("button", { name: "恢复草稿" }).click();
  await expect(input).toHaveValue("管理层在原文中如何解释这一变化？");
  await expect(input).toBeFocused();
});

test("compares quarters, stages the selected periods and returns the same evidence in Ask", async ({
  page,
}) => {
  const dock = await openDossierAgent(page, /美光/);
  await page.keyboard.press("Escape");
  const path = new URL(page.url()).pathname;
  await page.goto(`${path}?step=3`);
  const panel = page.getByRole("region", { name: "对比期间" });
  const table = panel.getByRole("table", { name: "两期财务对比" });
  await expect(table.getByRole("row")).toHaveCount(11);
  await panel.getByRole("radio", { name: "单季环比" }).click();
  await expect(table.getByRole("row")).toHaveCount(9);
  const start = (await panel.getByRole("button", { name: /选择基期/ }).textContent())?.trim();
  const end = (await panel.getByRole("button", { name: /选择对比期/ }).textContent())?.trim();
  const revenue = (await table.getByRole("row", { name: /营收/ }).textContent()) ?? "";
  await panel.getByRole("button", { name: "追问这两期" }).click();
  const input = dock.getByLabel("投委会质询问题");
  await expect(input).toHaveValue(new RegExp(`${start} 与 ${end}`));
  await expect(input).toBeFocused();
  await expect(dock.getByRole("article")).toHaveCount(0);
  await input.press("Enter");
  const response = dock.getByRole("table", { name: "两期财务对比" });
  await expect(dock.getByText("本地测算", { exact: true })).toBeVisible();
  await expect(response.getByRole("row", { name: /营收/ })).toHaveText(
    revenue.replaceAll(/\s+/g, ""),
  );
  await dock.locator("summary").filter({ hasText: "计算口径" }).click();
  await expect(dock.locator("details[open]").getByText(/基期绝对值/)).toBeVisible();
});

test("operates command and reference selectors by tap and preserves existing context", async ({
  page,
}) => {
  await openDossierAgent(page);
  await page.setViewportSize({ width: 375, height: 812 });
  const sheet = page.getByRole("dialog", { name: /投研 Agent/ });
  const field = sheet.getByLabel("投委会质询问题");
  await sheet.getByRole("button", { name: "打开质询命令" }).click();
  const commands = sheet.getByRole("listbox", { name: "命令" });
  await commands.getByRole("option", { name: /单季对比/ }).click();
  await expect(field).toHaveValue(/最新单季/);
  await sheet.getByRole("button", { name: "引用档案内容" }).click();
  await sheet.getByRole("option", { name: /H1/ }).click();
  await expect(field).toHaveValue(/最新单季.*「H1/);
  await expect(sheet.getByRole("region", { name: "对话" })).toHaveCount(0);
});
test("previews revisions and allows restoring a skipped proposal without writing", async ({
  page,
}) => {
  const dock = await openDossierAgent(page, /美光/);
  let writes = 0;
  await page.route("**/api/ai/agent/apply", (route) => {
    writes++;
    return route.fulfill({
      status: 409,
      json: { error: "档案内容已变更，本批修订均未写入。", code: "CONFLICT" },
    });
  });
  await dock.getByRole("button", { name: "重新审计" }).click();
  const review = dock.getByRole("region", { name: "修订提案" });
  const batch = review.getByRole("button", { name: "批量核对" });
  await expect(batch).toBeVisible();
  await expect(review.getByText("修订依据", { exact: true })).toBeVisible();
  await review.getByRole("button", { name: /跳过/ }).click();
  const deferred = review.getByRole("button", { name: /已跳过/ });
  await expect(deferred).toHaveCount(1);
  await deferred.click();
  await review.getByRole("button", { name: "恢复待审" }).click();
  await expect(deferred).toHaveCount(0);
  await batch.click();
  const options = review.getByRole("button", { name: /纳入修订/ });
  const count = await options.count();
  expect(count).toBeGreaterThan(1);
  await options.first().click();
  await expect(options.first()).toHaveAttribute("aria-pressed", "false");
  const confirm = review.getByRole("button", { name: `确认采纳 ${count - 1} 项` });
  await expect(confirm).toBeVisible();
  expect(writes).toBe(0);
  await confirm.click();
  await expect.poll(() => writes).toBe(1);
  await expect(confirm).toBeEnabled();
  await expect(options.first()).toHaveAttribute("aria-pressed", "false");
  await review.getByRole("button", { name: "取消批量核对" }).click();
  await expect(batch).toBeVisible();
  await expect(review.getByText("已采纳", { exact: true })).toHaveCount(0);
});
test("opens references at the selection, traps Escape and resumes typing after the insertion", async ({
  page,
}) => {
  const dock = await openDossierAgent(page);
  const input = dock.getByLabel("投委会质询问题");
  const picker = dock.getByRole("button", { name: "引用档案内容" });
  const options = dock.getByRole("listbox", { name: "引用档案内容" });
  await input.fill("核对旧值和最新数据");
  await input.press("ControlOrMeta+a");
  await input.press("ArrowLeft");
  await input.press("ArrowRight");
  await input.press("ArrowRight");
  await input.press("Shift+ArrowRight");
  await input.press("Shift+ArrowRight");
  const range = () =>
    input.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]);
  expect(await range()).toEqual([2, 4]);
  await picker.click();
  expect(await range()).toEqual([2, 4]);
  await expect(input).toBeFocused();
  await expect(options).toBeVisible();
  await input.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(input).toBeFocused();
  await picker.click();
  await input.press("ArrowUp");
  await expect(options.getByRole("option").last()).toHaveAttribute("aria-selected", "true");
  await expect(options.getByRole("option").last()).toBeInViewport();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toHaveValue(/^核对「H1.*」和最新数据$/);
  await page.keyboard.insertText("对应证据");
  await expect(input).toHaveValue(/^核对「H1.*」对应证据和最新数据$/);
  await expect(dock.getByRole("region", { name: "对话" })).toHaveCount(0);
});
