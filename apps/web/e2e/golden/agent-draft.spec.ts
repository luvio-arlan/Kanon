import { expect, type Page, test } from "@playwright/test";
import { agentDock } from "../support/agent-dock";
import { loginAsDemo } from "../support/demo-login";

async function holdDockUntilInput(page: Page) {
  return page.evaluate(() => {
    const original = document.startViewTransition;
    if (!original || matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    document.startViewTransition = (options) => {
      document.startViewTransition = original;
      const update = typeof options === "function" ? options : options?.update;
      const typed = new Promise<void>((resolve) => {
        window.addEventListener("continue-snapshot", () => resolve(), { once: true });
      });
      document.documentElement.setAttribute("data-dock-started", "");
      return original.call(document, async () => {
        await typed;
        await update?.();
      });
    };
    return true;
  });
}

async function exerciseDraftFailure(page: Page, duringOpening: boolean) {
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  const open = page.getByRole("button", { name: "打开投研 Agent" });
  await open.waitFor();
  const held = duringOpening && (await holdDockUntilInput(page));
  await open.click();
  if (held) await expect(page.locator("[data-dock-started]")).toHaveCount(1);
  const dock = agentDock(page);
  const input = dock.getByLabel("投委会质询问题");
  const notes = page.getByLabel("补充研判");
  let saves = 0;
  let asks = 0;
  await page.route("**/api/theses/**", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    saves++;
    await route.fulfill({ status: 503, json: { error: "offline" } });
  });
  await page.route("**/api/ai/agent/**", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    asks++;
    await route.fulfill({ status: 503, json: { error: "unexpected" } });
  });
  await notes.fill("尚未同步的新经营判断");
  if (held) {
    await expect(notes).toHaveValue("尚未同步的新经营判断");
    await page.evaluate(() => window.dispatchEvent(new Event("continue-snapshot")));
  }
  await input.fill("最关键的反证是什么？");
  await input.press("Enter");
  await expect(page.getByText("档案仍有未保存的修改，请先处理保存问题。").first()).toBeVisible();
  await expect(input).toHaveValue("最关键的反证是什么？");
  await expect(notes).toHaveValue("尚未同步的新经营判断");
  expect(saves).toBeGreaterThan(0);
  expect(asks).toBe(0);
}

test("keeps both drafts and blocks the Agent if the dossier cannot be saved", async ({ page }) => {
  await exerciseDraftFailure(page, false);
});

test("protects edits typed while the browser captures the opening dock", async ({ page }) => {
  await exerciseDraftFailure(page, true);
});

test("requires two comparable disclosures before reporting added risk language", async ({
  page,
}) => {
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  const dock = agentDock(page);
  const input = dock.getByLabel("投委会质询问题");
  await input.fill("FY1998 年报新增风险措辞是什么？");
  const response = page.waitForResponse((r) => r.url().endsWith("/api/ai/agent/ask"));
  await input.press("Enter");
  expect((await response).ok()).toBe(true);
  await expect(dock.getByText(/单份原文无法证明措辞发生变化/).first()).toBeVisible();
});
