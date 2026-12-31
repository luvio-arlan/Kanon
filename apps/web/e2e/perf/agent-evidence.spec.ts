import fs from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { agentDock } from "../support/agent-dock";
import { loginAsDemo } from "../support/demo-login";

interface Measurement {
  ms: number;
  step: string;
  citation: string;
}

function visibleEvidence() {
  const el = document.querySelector<HTMLElement>("[data-audit-evidence]");
  if (!el || el === window.beforeRun) return null;
  const nodes = Array.from(
    el.querySelectorAll<HTMLElement>("[data-audit-finding],[data-audit-citation]"),
  );
  if (nodes.length !== 2) return null;
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (
      !node.textContent?.trim() ||
      !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      return null;
    const target = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(8, r.height / 2));
    if (!target || !node.contains(target)) return null;
  }
  return el;
}

declare global {
  interface Window {
    beforeRun?: HTMLElement | null;
    startedRun?: number;
  }
}

async function measureRun(page: Page) {
  const rerun = agentDock(page).getByRole("button", { name: "重新审计" });
  await expect(rerun).toBeVisible();
  await page.evaluate(() => {
    window.startedRun = undefined;
    window.beforeRun = document.querySelector<HTMLElement>("[data-audit-evidence]");
    document.addEventListener(
      "click",
      () => {
        window.startedRun = performance.now();
      },
      { capture: true, once: true },
    );
  });
  const stream = page.waitForResponse(
    (r) => r.url().endsWith("/api/ai/agent") && r.request().method() === "POST",
  );
  await rerun.click();
  const response = await stream;
  expect(response.status()).toBe(200);
  const element = await page.waitForFunction(visibleEvidence, undefined, {
    polling: "raf",
    timeout: 10_000,
  });
  const hit = await element.evaluate((el) => {
    if (!el || el === window.beforeRun || !window.startedRun)
      throw new Error("Expected new evidence");
    return {
      ms: Math.round(performance.now() - window.startedRun),
      step: el.dataset.auditEvidence ?? "",
      citation: el.querySelector<HTMLElement>("[data-audit-citation]")?.textContent ?? "",
    };
  });
  await expect(rerun).toBeVisible();
  await expect(agentDock(page).getByRole("region", { name: "审计结论" })).toBeVisible();
  return hit;
}

test("first visible attributed finding after initiating a new local audit", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const cpu = Number(process.env.KANON_PERF_CPU ?? 2);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await loginAsDemo(page);
  await page.getByRole("link", { name: "英伟达" }).click();
  await page.getByRole("button", { name: "打开投研 Agent" }).click();
  const runs: Measurement[] = [];
  for (let i = 0; i < 3; i += 1) {
    runs.push(await measureRun(page));
  }
  fs.mkdirSync("test-results", { recursive: true });
  fs.writeFileSync("test-results/agent-evidence.json", JSON.stringify({ cpu, runs }, null, 2));
  await page.screenshot({ path: "test-results/agent-evidence.png" });
  await context.close();
  expect(runs.every((r) => r.step === "1" && r.citation.includes("NVDA"))).toBe(true);
  expect(Math.max(...runs.map((r) => r.ms))).toBeLessThan(2000);
});
