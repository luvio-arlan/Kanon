import { expect, type Page } from "@playwright/test";

export async function openStep(page: Page, thesisPath: string, step: number) {
  await page.goto(`${thesisPath}?step=${step}`);
  await expect(page.getByRole("button", { name: "打开投研 Agent" })).toBeVisible();
}

export async function walkFalsificationGate(page: Page, thesisPath: string) {
  await page.route("**/api/theses/**", (route) =>
    route.request().method() === "PATCH" ? route.abort() : route.continue(),
  );
  await openStep(page, thesisPath, 2);
  await page.getByRole("button", { name: "证伪预警", exact: true, pressed: false }).first().click();
  const prompt = page.getByRole("group", { name: /写下触发它的证据/ });
  const confirm = prompt.getByRole("button", { name: "确认证伪预警" });
  await expect(confirm).toBeDisabled();
  await prompt.getByLabel("证伪证据").fill("Q3 毛利率 41%，跌破红线 45%");
  await confirm.click();
  await expect(prompt).toHaveCount(0);
  await expect(
    page.getByLabel("记录财报佐证或证伪信号").filter({ hasText: "跌破红线" }),
  ).toHaveCount(1);
}
