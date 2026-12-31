import { expect, type Locator, type Page } from "@playwright/test";

export const agentDock = (page: Page) => page.getByRole("complementary", { name: /投研 Agent/ });

export async function checkAuditEvidence(dock: Locator) {
  await expect(dock.getByRole("button", { name: "查看本次审计用价" })).toBeVisible();
  const evidence = dock.getByRole("region", { name: "审计依据" });
  await expect(evidence.locator("[data-audit-citation]")).toHaveText(/T1 · .*NVDA/);
  await evidence.getByRole("button", { name: /逐项核对/ }).click();
  const search = evidence.getByLabel("搜索审计依据");
  await search.fill("T1");
  await expect(evidence.getByRole("listitem")).toHaveCount(1);
  await expect(evidence.getByRole("listitem")).toContainText("ROIC");
  await search.fill("T9000");
  await expect(evidence.getByRole("status")).toHaveText("找到 0 项");
  await evidence.getByRole("button", { name: /收起/ }).click();
}
