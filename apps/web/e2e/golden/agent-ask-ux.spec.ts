import { expect, type Page, test } from "@playwright/test";
import { agentDock } from "../support/agent-dock";
import { readDemoAccount } from "../support/fixtures";

const QUICK_PROMPT = "若毛利率下滑 3pct 对买点的影响？";
const UNVERIFIED_SENTENCE =
  "无法从现有证据测算毛利率下滑3pct对安全买点的影响，也无法推断管理层是否会调整定价或成本结构。";

const MOCK_ASK_RESPONSE = {
  engine: "vercel-ai-sdk",
  answer: `${UNVERIFIED_SENTENCE}\n\n原因：现有估值资料仅披露三情景目标价与 15% 年化安全买点，未提供毛利率对自由现金流与目标价的传导假设。`,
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

async function openNvdaAgent(page: Page) {
  const demo = readDemoAccount();
  await page.goto("/login");
  await page.getByLabel("手机号").fill(demo.phone.replace(/^\+86/, ""));
  await page.getByPlaceholder("输入登录密码").fill(demo.password);
  await page.getByRole("button", { name: "进入工作台" }).click();
  await page.getByRole("link", { name: "英伟达" }).click();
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

  const dock = await openNvdaAgent(page);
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

  const unverified = dock.getByText(UNVERIFIED_SENTENCE);
  await expect(unverified).toBeVisible();
  await unverified.hover();
  const card = page.locator(".kanon-glass-card");
  await expect(card).toBeVisible();
  await expect(card.getByText("原文核验提示")).toBeVisible();
  await expect(card.getByText("2 项")).toBeVisible();
  await expect(card.getByText("引用与论述不相关")).toHaveCount(1);
  await expect(card.getByText("数值「3pct」未在引用原文或匹配概念事实中核验通过")).toBeVisible();
  const backdrop = await card.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(backdrop).toContain("blur");
});
