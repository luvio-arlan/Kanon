import type { Page } from "@playwright/test";

declare global {
  interface Window {
    kanonHeadings?: string[];
    kanonFramesWithHeading?: number;
  }
}

const FRAMES_BEFORE_LATE_CODE = 30;

async function delayLazyChunks(page: Page, path: string): Promise<void> {
  const html = await (await page.request.get(path)).text();
  const initial = new Set([...html.matchAll(/<script[^>]+src="([^"?]+)/g)].map((m) => m[1]));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    if (!initial.has(new URL(route.request().url()).pathname))
      await page.waitForFunction(
        (frames) => (window.kanonFramesWithHeading ?? 0) > frames,
        FRAMES_BEFORE_LATE_CODE,
      );
    await route.continue();
  });
}

export async function openWithLateChunks(page: Page, path: string): Promise<void> {
  await delayLazyChunks(page, path);
  await page.addInitScript(() => {
    const seen: string[] = [];
    window.kanonHeadings = seen;
    const tick = () => {
      const heading = [...document.querySelectorAll("h1")].find((h) => h.checkVisibility());
      const text = heading?.textContent ?? "";
      if (text !== (seen.at(-1) ?? "")) seen.push(text);
      if (text) window.kanonFramesWithHeading = (window.kanonFramesWithHeading ?? 0) + 1;
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.goto(path);
}

export function headingsShown(page: Page): Promise<string[]> {
  return page.evaluate(() => window.kanonHeadings ?? []);
}

export async function openInteractive(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => {
    const heading = [...document.querySelectorAll("h1")].find((h) => h.checkVisibility());
    return !!heading && Object.keys(heading).some((key) => key.startsWith("__reactFiber$"));
  });
}
