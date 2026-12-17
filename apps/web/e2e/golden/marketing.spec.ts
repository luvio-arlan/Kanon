import path from "node:path";
import { expect, test } from "@playwright/test";

const site = path.resolve(process.cwd(), "../../marketing");

for (const width of [375, 1440]) {
  test(`marketing: cinematic homepage and interactive instruments at ${width}px`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.route("https://kanon.test/**", async (route) => {
      const file = new URL(route.request().url()).pathname.slice(1) || "index.html";
      if (!/^[\w./-]+$/.test(file) || file.includes("..") || file.endsWith(".mp4")) {
        errors.push(file);
        return route.abort();
      }
      return route.fulfill({ path: path.join(site, file) });
    });
    await page.goto("https://kanon.test/");
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('italic 80px "Instrument Serif"'))).toBe(
      true,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.locator("#themeToggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    if (width < 960) {
      await page.locator("#mobileMenuBtn").click();
      await page.locator('#mobileDrawer a[href="#instrument"]').click();
      await expect(page.locator("#mobileDrawer")).toHaveAttribute("aria-hidden", "true");
    }
    await page.locator("#previewLink").click();
    await expect(page.locator("#preview")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator('[data-tk="TSM"]').click();
    await expect(page.locator("#gPrice")).toHaveText("$265");
    await page.locator(".lm-cell.center").scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.locator(".lm-cell.center").press("ArrowRight");
    await expect(page.locator("#matrixDetail")).toHaveText("$10.60 × 28 = $296.80");
    for (const tab of ["red", "vp", "lock", "val"]) {
      await page.locator(`#tab-${tab}`).click();
      await expect(page.locator(`#panel-${tab}`)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
