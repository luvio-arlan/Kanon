import path from "node:path";
import { expect, test } from "@playwright/test";

const site = path.resolve(process.cwd(), "../../marketing");

for (const width of [375, 1440]) {
  test(`marketing: steps, calculator and proposal respond at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "reduce" });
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
    for (const font of ['800 80px "Geist"', '900 80px "Noto Serif SC"', '500 18px "Noto Sans SC"'])
      expect(await page.evaluate((name) => document.fonts.check(name), font)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.keyboard.press("3");
    await expect(page.getByRole("heading", { name: "每个数字，都有出处。" })).toBeInViewport();
    const example = page.getByRole("link", { name: "免登录试用财报对比" });
    await expect(example).toHaveAttribute(
      "href",
      "https://app.kanon.hk/sample/nvda#sample-comparison",
    );
    await expect(example).toBeInViewport();
    await page.keyboard.press("5");
    await expect(page.getByRole("heading", { name: "规则先定好，心就不慌。" })).toBeInViewport();

    await expect(page.locator("#filmClock")).toHaveText("00:50");
    await expect(page.locator("#priceOut")).toHaveText("190.1 元");
    await page.locator("#growth").press("ArrowRight");
    await expect(page.locator("#priceOut")).toHaveText("195.1 元");

    await page.locator("#accept").click();
    await expect(page.locator("#result")).toHaveText("已写入档案，旧版本还留着。");
    await page.locator("#later").click();
    await expect(page.locator("#result")).toHaveText("没有改动，这条建议先放着。");

    await expect(page.getByRole("link", { name: "luvio8888@gmail.com" })).toHaveAttribute(
      "href",
      "mailto:luvio8888@gmail.com?subject=KANON",
    );
    await expect(page.getByRole("link", { name: "@Luvio8888" })).toHaveAttribute(
      "href",
      "https://x.com/Luvio8888",
    );
    expect(errors).toEqual([]);
  });
}
