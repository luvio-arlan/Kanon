import { expect, test } from "@playwright/test";
import { untilShown } from "../support/page-takeover";

test("a public visitor compares actual disclosure periods without an account or any API calls", async ({
  page,
}) => {
  const hits: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) hits.push(request.url());
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/sample/nvda#sample-comparison");
  const compareLink = page.getByRole("link", { name: "对比两期财报" });
  expect((await compareLink.boundingBox())?.height).toBeGreaterThanOrEqual(40);
  const panel = page.getByRole("region", { name: "对比期间" });
  const table = panel.getByRole("table", { name: "两期财务对比" });
  await expect(panel).toBeInViewport();
  await expect(table).toContainText("FY2026 Q3");
  await expect(table).toContainText("FY2027 Q3");
  await expect(table).toContainText("+103.2%");
  await untilShown(
    () => panel.getByRole("radio", { name: "单季环比" }).click(),
    table.getByText("FY2027 Q2", { exact: true }),
  );
  await expect(table).toContainText("FY2027 Q2");
  await expect(table).not.toContainText("FY2026 Q3");
  await panel
    .getByText(/计算口径/)
    .first()
    .click();
  await expect(panel.getByText(/变化率以基期绝对值为分母/)).toBeVisible();
  await panel.getByRole("radio", { name: "年度对比" }).click();
  await expect(table).toContainText("FY2025");
  await expect(table).toContainText("FY2026");
  await expect(panel.getByText("追问这两期")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "复制表格" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(hits).toEqual([]);
});
