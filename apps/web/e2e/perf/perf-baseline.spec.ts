import fs from "node:fs";
import { type BrowserContext, type CDPSession, expect, test } from "@playwright/test";
import { readDemoAccount } from "../support/fixtures";

declare global {
  interface Window {
    kanonLcp?: number;
  }
}

const RUNS = 3;

interface Traffic {
  jsKB: number;
  totalKB: number;
  requests: number;
  apiCalls: string[];
}

async function prepareSession(cdp: CDPSession) {
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (!process.env.KANON_PERF_THROTTLE) return;
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 60,
    downloadThroughput: (10 * 1024 * 1024) / 8,
    uploadThroughput: (5 * 1024 * 1024) / 8,
  });
}

function trackTraffic(cdp: CDPSession): Traffic {
  const traffic: Traffic = { jsKB: 0, totalKB: 0, requests: 0, apiCalls: [] };
  const types = new Map<string, string>();
  cdp.on("Network.responseReceived", (e) => {
    types.set(e.requestId, e.type);
    if (e.response.url.includes("/api/")) traffic.apiCalls.push(new URL(e.response.url).pathname);
  });
  cdp.on("Network.loadingFinished", (e) => {
    traffic.requests += 1;
    traffic.totalKB += e.encodedDataLength / 1024;
    if (types.get(e.requestId) === "Script") traffic.jsKB += e.encodedDataLength / 1024;
  });
  return traffic;
}

async function measure(context: BrowserContext, url: string) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await prepareSession(cdp);
  const traffic = trackTraffic(cdp);
  await page.addInitScript(() => {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.kanonLcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await page.goto(url, { waitUntil: "load" });
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const navTiming = nav instanceof PerformanceNavigationTiming ? nav : null;
    return {
      ttfb: navTiming ? navTiming.responseStart - navTiming.requestStart : 0,
      fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
      lcp: window.kanonLcp ?? 0,
      load: navTiming?.loadEventEnd ?? 0,
      domNodes: document.getElementsByTagName("*").length,
    };
  });
  await page.close();
  return { ...timing, ...traffic };
}

function median(runs: Record<string, number | string[]>[]) {
  const out: Record<string, number | string[]> = { ...runs[0] };
  for (const [key, first] of Object.entries(runs[0] ?? {})) {
    if (typeof first !== "number") continue;
    const sorted = runs.map((r) => Number(r[key])).sort((a, b) => a - b);
    out[key] = Math.round((sorted[Math.floor(sorted.length / 2)] ?? 0) * 10) / 10;
  }
  return out;
}

async function sample(context: BrowserContext, url: string) {
  await measure(context, url);
  const runs = [];
  for (let i = 0; i < RUNS; i += 1) runs.push(await measure(context, url));
  return median(runs);
}

async function loginAndFindThesis(context: BrowserContext): Promise<string> {
  const page = await context.newPage();
  const demo = readDemoAccount();
  await page.goto("/login");
  await page.getByLabel("手机号").fill(demo.phone.replace(/^\+86/, ""));
  await page.getByPlaceholder("输入登录密码").fill(demo.password);
  await page.getByRole("button", { name: "进入工作台" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  const href = await page.locator('a[href^="/thesis/"]').first().getAttribute("href");
  expect(href).toBeTruthy();
  await page.close();
  return (href ?? "").split("?")[0] ?? "";
}

test("perf baseline", async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  const results: Record<string, unknown> = {};
  results["/login"] = await sample(await browser.newContext({ baseURL }), "/login");
  const context = await browser.newContext({ baseURL });
  const thesis = await loginAndFindThesis(context);
  const urls = ["/", "?step=1", "?step=3", "?step=4", "/present", "/lab"];
  for (const suffix of urls) {
    const url = suffix.startsWith("/") && suffix !== "/present" ? suffix : `${thesis}${suffix}`;
    results[url.replace(thesis, "/thesis/[id]")] = await sample(context, url);
  }
  fs.mkdirSync("test-results", { recursive: true });
  fs.writeFileSync("test-results/perf.json", JSON.stringify(results, null, 2));
});
