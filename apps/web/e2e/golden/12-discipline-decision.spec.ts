import { LedgerAccountListResponseSchema } from "@kanon/core";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { parseApiResponse } from "../support/contracts";
import { readSharedState } from "../support/fixtures";

async function createAlert(req: APIRequestContext, kind: string, thesisId: string, title: string) {
  const res = await req.post("/api/inbox", {
    data: { kind, thesisId, severity: "warn", title, body: "事实" },
  });
  expect(res.status()).toBe(201);
}

async function ensureLedgerAccount(req: APIRequestContext) {
  const list = await req.get("/api/portfolio/ledger");
  const { accounts } = await parseApiResponse(list, LedgerAccountListResponseSchema, "ledger");
  if (accounts.length > 0) return;
  const res = await req.post("/api/portfolio/ledger", {
    data: {
      op: "create_account",
      name: "主投研账本",
      baseCurrency: "USD",
      initialCash: 10_000,
      noLeverageConfirmed: true,
    },
  });
  expect(res.status()).toBe(201);
}

const openInbox = (page: Page) => page.getByRole("button", { name: /研究收件箱/ }).click();

const alertRow = (page: Page, title: string) =>
  page.getByText(title, { exact: true }).locator("xpath=ancestor::div[contains(@class,'p-4')][1]");

const decisionSaved = (page: Page) =>
  page.waitForResponse((r) => r.url().endsWith("/api/inbox/decisions") && r.status() === 201);

async function executeOpensPrefilledLedger(page: Page, title: string) {
  await openInbox(page);
  await alertRow(page, title).getByRole("button", { name: "已执行", exact: true }).click();
  await Promise.all([
    decisionSaved(page),
    alertRow(page, title).getByRole("button", { name: "确认已执行", exact: true }).click(),
  ]);
  const ledger = page.getByRole("dialog", { name: "账本" });
  await expect(ledger).toBeVisible();
  await expect(ledger.getByPlaceholder("代码")).toHaveValue("NVDA");
  await ledger.getByPlaceholder("数量").fill("１２");
  await ledger.getByRole("button", { name: "收起记账" }).click();
  await ledger.getByRole("button", { name: "登记成交" }).click();
  await expect(ledger.getByPlaceholder("数量")).toHaveValue("１２");
  await page.keyboard.press("Escape");
  await expect(ledger).toBeHidden();
  await openInbox(page);
  await expect(alertRow(page, title).getByText("已执行", { exact: true })).toBeVisible();
}

async function dismissNeedsReason(page: Page, title: string) {
  const row = alertRow(page, title);
  await row.getByRole("button", { name: "忽略", exact: true }).click();
  const confirm = row.getByRole("button", { name: "忽略", exact: true });
  await expect(confirm).toBeDisabled();
  await row.getByRole("textbox", { name: "忽略理由" }).fill("季末再平衡");
  const reason = row.getByRole("textbox", { name: "忽略理由" });
  await reason.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(confirm).toBeEnabled();
  await reason.press("Escape");
  await expect(reason).toBeHidden();
  await row.getByRole("button", { name: "忽略", exact: true }).click();
  await reason.fill("季末再平衡");
  await Promise.all([decisionSaved(page), confirm.click()]);
  await expect(row.getByText("已忽略 · 季末再平衡")).toBeVisible();
}

test.describe
  .serial("12 · Discipline decision loop (已执行 / 忽略)", () => {
    test("「已执行」 opens the prefilled ledger form; 「忽略」 requires a reason; both stick", async ({
      browser,
      baseURL,
    }) => {
      if (!baseURL) throw new Error("baseURL required");
      const thesisId = readSharedState().nvdaThesisId;
      if (!thesisId) throw new Error("Missing nvdaThesisId");
      const owner = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
      const req = owner.context.request;
      const run = Date.now().toString(36);
      const entryTitle = `NVDA 价格进入 20% IRR 区间 · ${run}`;
      const breachTitle = `NVDA 仓位 18.3% 超过上限 15% · ${run}`;
      await ensureLedgerAccount(req);
      await createAlert(req, "irr_ladder_entry", thesisId, entryTitle);
      await createAlert(req, "position_limit_breach", thesisId, breachTitle);

      const page = await owner.context.newPage();
      await page.goto("/");
      await executeOpensPrefilledLedger(page, entryTitle);
      await dismissNeedsReason(page, breachTitle);
      await owner.context.close();
    });
  });
