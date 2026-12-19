import { expect, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { CreateThesisResponseSchema, parseApiResponse } from "../support/contracts";

test("restores live assumptions after refresh and reopens the server snapshot", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error("baseURL required");
  const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.analyst);
  const created = await context.request.post("/api/theses", {
    data: { ticker: "NVDA", companyName: "英伟达", sectorTag: "半导体", currentPrice: 135 },
  });
  const { thesis } = await parseApiResponse(
    created,
    CreateThesisResponseSchema,
    "create valuation thesis",
  );
  const page = await context.newPage();
  await page.goto(`/thesis/${thesis.id}?step=4`);
  const models = page.getByRole("tab", { name: "模型", exact: true });
  await models.click();
  const panel = page.getByRole("tabpanel", { name: "模型", exact: true });
  await expect(panel).toBeVisible();
  await expect(models).toHaveAttribute(
    "aria-controls",
    (await panel.getAttribute("id")) ?? "missing",
  );
  const wacc = page.getByLabel("WACC (%)", { exact: true });
  await wacc.fill("11");
  await page.getByLabel("负责人").fill("研究组");
  const note = page.getByLabel("假设备注");
  await note.fill("基准假设");
  await page.reload();
  await models.click();
  await expect(wacc).toHaveValue("11");
  await expect(page.getByLabel("负责人")).toHaveValue("研究组");
  await expect(note).toHaveValue("基准假设");
  await page.getByRole("button", { name: "保存快照" }).click();
  const aligned = page.getByText("当前快照 · 数值一致");
  await expect(aligned).toBeVisible();
  await wacc.fill("13");
  await expect(aligned).toHaveCount(0);
  await page.getByRole("button", { name: "载入", exact: true }).click();
  await expect(wacc).toHaveValue("11");
  await expect(aligned).toBeVisible();
  await context.close();
});
