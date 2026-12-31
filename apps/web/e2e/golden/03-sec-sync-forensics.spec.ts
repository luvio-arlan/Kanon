import { expect, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { parseApiResponse, SecSyncResponseSchema } from "../support/contracts";
import { getCronSecret, readSharedState } from "../support/fixtures";

test.describe
  .serial("03 · SEC Sync, PIT Forensics & Split-Aware Restatement Filter", () => {
    test("syncs NVDA SEC data in Step 3 and separates real restatement from split recast", async ({
      browser,
      baseURL,
    }) => {
      if (!baseURL) throw new Error("baseURL required");
      const state = readSharedState();
      const thesisId = state.nvdaThesisId;
      if (!thesisId) throw new Error("Missing nvdaThesisId from chapter 02");

      const { context } = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
      const tickRes = await context.request.post("/api/internal/jobs/tick", {
        headers: { Authorization: `Bearer ${getCronSecret()}` },
      });
      expect(tickRes.status()).toBe(200);

      const page = await context.newPage();
      await page.goto(`/thesis/${thesisId}?step=3`);

      const syncBtn = page.getByRole("button", { name: "同步 SEC" });
      await expect(syncBtn).toBeVisible();

      const [secRes] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes("/api/sec/NVDA") && r.request().method() === "POST",
        ),
        syncBtn.click(),
      ]);
      expect(secRes.status()).toBe(200);
      const synced = await parseApiResponse(secRes, SecSyncResponseSchema, "POST /api/sec/NVDA");
      expect(synced.warehouseSynced).toBe(true);

      expect(synced.restatements.length).toBe(1);
      expect(synced.restatements[0]?.concept).toBe("revenue");
      expect(synced.restatements[0]?.kind).toBe("restatement");

      await expect(page.getByText(/FY202\d/).first()).toBeVisible();
      await expect(page.getByText("SEC EDGAR", { exact: true })).toBeVisible();
      const panel = page.getByRole("region", { name: "对比期间" });
      await panel.getByRole("radio", { name: "单季环比" }).click();
      await expect(panel.getByRole("status")).toContainText("至少两期同口径财报");
      await expect(panel.getByRole("button", { name: "追问这两期" })).toHaveCount(0);
      await context.close();
    });
  });
