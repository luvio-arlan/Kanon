import fs from "node:fs";
import { type BrowserContext, type CDPSession, expect, test } from "@playwright/test";
import { readDemoAccount } from "../support/fixtures";

declare global {
  interface Window {
    kanonLcp?: number;
    kanonLcpNode?: string;
    kanonCls?: number;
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

function observeVitals() {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as LargestContentfulPaint[]) {
      window.kanonLcp = entry.startTime;
      const el = entry.element;
      window.kanonLcpNode = el ? `${el.tagName.toLowerCase()} ${el.textContent?.slice(0, 40)}` : "";
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[]) {
      window.kanonCls = (window.kanonCls ?? 0) + entry.value;
    }
  }).observe({ type: "layout-shift", buffered: true });
}

function readVitals() {
  const apiMs = performance
    .getEntriesByType("resource")
    .filter((r) => new URL(r.name).pathname.startsWith("/api/"))
    .reduce((sum, r) => sum + r.duration, 0);
  const nav = performance.getEntriesByType("navigation")[0];
  const navTiming = nav instanceof PerformanceNavigationTiming ? nav : null;
  return {
    apiMs,
    ttfb: navTiming ? navTiming.responseStart - navTiming.requestStart : 0,
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
    lcp: window.kanonLcp ?? 0,
    lcpNode: window.kanonLcpNode ?? "",
    cls: Math.round((window.kanonCls ?? 0) * 1000) / 1000,
    load: navTiming?.loadEventEnd ?? 0,
    domNodes: document.getElementsByTagName("*").length,
  };
}

async function measure(context: BrowserContext, url: string) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await prepareSession(cdp);
  const traffic = trackTraffic(cdp);
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 120));
  });
  await page.addInitScript(observeVitals);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.kanonLcp && document.fonts.status === "loaded");
  const required = url.includes("step=3")
    ? "/intake"
    : url.includes("?step=") || url === "/"
      ? "/api/market/quotes"
      : "";
  if (required)
    await page.waitForFunction(
      (path) =>
        performance
          .getEntriesByType("resource")
          .some((r) => new URL(r.name).pathname.endsWith(path)),
      required,
    );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const timing = await page.evaluate(readVitals);
  expect(new URL(page.url()).pathname).toBe(new URL(url, "http://localhost").pathname);
  expect(errors, url).toEqual([]);
  await page.close();
  return { ...timing, ...traffic, errors };
}

function median(runs: Record<string, number | string | string[]>[]) {
  const out: Record<string, number | string | string[]> = { ...runs[0] };
  for (const [key, first] of Object.entries(runs[0] ?? {})) {
    if (typeof first !== "number") continue;
    const sorted = runs.map((r) => Number(r[key])).sort((a, b) => a - b);
    out[key] = Math.round((sorted[Math.floor(sorted.length / 2)] ?? 0) * 1000) / 1000;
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
  const urls = ["/", "?step=1", "?step=2", "?step=3", "?step=4", "?step=5", "/present", "/lab"];
  for (const suffix of urls) {
    const url = suffix.startsWith("/") && suffix !== "/present" ? suffix : `${thesis}${suffix}`;
    results[url.replace(thesis, "/thesis/[id]")] = await sample(context, url);
  }
  fs.mkdirSync("test-results", { recursive: true });
  fs.writeFileSync("test-results/perf.json", JSON.stringify(results, null, 2));
});
