import fs from "node:fs";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { loginAsDemo } from "../support/demo-login";

const WINDOW_MS = 1_200;
const SLOW_FRAME_MS = 34;
const STALL_MS = 150;

interface FrameLog {
  frames: number[];
  long: { at: number; ms: number }[];
  shifts: number;
  from: number;
}

declare global {
  interface Window {
    kanonFrameLog?: FrameLog;
    stopKanonObservers?: () => void;
  }
}

interface Reading {
  firstFrameMs: number;
  worstFrameMs: number;
  slowFrames: number;
  longTaskMs: number;
  shift: number;
}

function startLog() {
  const log: FrameLog = { frames: [], long: [], shifts: 0, from: performance.now() };
  window.kanonFrameLog = log;
  const observe = (type: string, record: (entry: PerformanceEntry) => void) => {
    const observer = new PerformanceObserver((list) => list.getEntries().forEach(record));
    observer.observe({ type });
    return () => {
      observer.takeRecords().forEach(record);
      observer.disconnect();
    };
  };
  const tasks = observe("longtask", (e) => log.long.push({ at: e.startTime, ms: e.duration }));
  const shifts = observe("layout-shift", (e) => {
    if ("value" in e && typeof e.value === "number") log.shifts += e.value;
  });
  window.stopKanonObservers = () => {
    tasks();
    shifts();
  };
  const tick = (now: number) => {
    log.frames.push(now);
    if (window.kanonFrameLog === log) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function readLog(windowMs: number): Promise<FrameLog> {
  return new Promise((resolve) => {
    const settle = () => {
      const log = window.kanonFrameLog;
      if (log && performance.now() - log.from >= windowMs) {
        window.stopKanonObservers?.();
        window.stopKanonObservers = undefined;
        window.kanonFrameLog = undefined;
        resolve(log);
      } else requestAnimationFrame(settle);
    };
    settle();
  });
}

async function record(page: Page, act: () => Promise<void>): Promise<Reading> {
  await page.evaluate(startLog);
  await act();
  const log = await page.evaluate(readLog, WINDOW_MS);
  const gaps = log.frames.slice(1).map((t, i) => t - (log.frames[i] ?? t));
  return {
    firstFrameMs: Math.round((log.frames[1] ?? 0) - log.from),
    worstFrameMs: Math.round(Math.max(0, ...gaps)),
    slowFrames: gaps.filter((g) => g > SLOW_FRAME_MS).length,
    longTaskMs: Math.round(log.long.reduce((sum, l) => sum + l.ms, 0)),
    shift: Math.round(log.shifts * 1000) / 1000,
  };
}

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first();

function assertNoStalls(readings: Record<string, Reading>) {
  fs.mkdirSync("test-results", { recursive: true });
  fs.writeFileSync("test-results/interaction.json", JSON.stringify(readings, null, 2));
  const stalled = Object.entries(readings).filter(
    ([, r]) => r.worstFrameMs > STALL_MS || r.longTaskMs > STALL_MS,
  );
  expect(stalled, "every interaction stays under the stall budget").toEqual([]);
}

async function openCockpit(browser: Browser, baseURL?: string) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await loginAsDemo(page);
  await page.locator("[data-quotes-pending]").first().waitFor({ state: "detached" });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", {
    rate: Number(process.env.KANON_PERF_CPU ?? 2),
  });
  return page;
}

test("interaction smoothness", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const page = await openCockpit(browser, baseURL);
  const out: Record<string, Reading> = {};
  const run = async (label: string, act: () => Promise<void>) => {
    out[label] = await record(page, act);
  };
  const pressEscape = () => page.keyboard.press("Escape");
  const firstDossier = page.getByRole("region", { name: "跟踪标的列表" }).getByRole("link").first();

  await run("inspect quote", () => button(page, "查看 NVDA 估值用价").click());
  await run("close quote", pressEscape);
  await run("keyboard help", () => page.keyboard.press("Shift+?"));
  await run("close keyboard help", pressEscape);
  await run("home → dossier", () => firstDossier.click());
  await page.waitForURL(/\/thesis\//);
  await page.getByRole("heading", { level: 1 }).waitFor();
  for (const step of ["2", "3", "4", "5", "1"])
    await run(`step ${step}`, () => page.keyboard.press(step));
  await run("open agent", () => page.keyboard.press("Meta+j"));
  await run("close agent", () => page.keyboard.press("Meta+j"));
  await run("open command menu", () => page.keyboard.press("Meta+k"));
  await run("close command menu", pressEscape);
  await run("collapse sidebar", () => button(page, "收起侧栏").click());
  await run("expand sidebar", () => button(page, "展开侧栏").click());
  await run("dossier → home", () =>
    page.getByRole("link", { name: "返回研究工作台" }).first().click(),
  );
  await page.getByRole("region", { name: "跟踪标的列表" }).waitFor();
  await run("home view: matrix", () => button(page, "横向赔率矩阵").click());
  await run("home view: overview", () => button(page, /^研究总览/).click());
  await run("open stress sheet", () => button(page, "组合压力测试").click());
  await run("close stress sheet", pressEscape);
  await run("open settings", () => button(page, "工作台设置").click());
  await run("close settings", pressEscape);
  await run("open new dossier", () => button(page, "新建标的").click());
  await run("close new dossier", pressEscape);

  assertNoStalls(out);
});
