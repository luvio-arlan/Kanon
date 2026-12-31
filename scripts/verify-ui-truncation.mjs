#!/usr/bin/env node
import { createRequire } from "node:module";

const BASE_URL = process.argv[2] || "http://127.0.0.1:3141";
const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const THEMES = ["light", "dark"];
const ROUTES = ["/login", "/register", "/sample/nvda"];

function collectOverflowIssues() {
  const selectors = "button, h1, h2, h3, nav a, [role='tab']";
  const isOverflowing = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    if (el.getAttribute("title") || el.getAttribute("aria-label")) return false;
    const ox = window.getComputedStyle(el).overflowX;
    if (ox === "auto" || ox === "scroll") return false;
    return el.scrollWidth > el.clientWidth + 2;
  };
  return [...document.querySelectorAll(selectors)].filter(isOverflowing).map((el) => ({
    tag: el.tagName.toLowerCase(),
    text: (el.textContent || "").trim().slice(0, 40),
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
}

async function auditPage(page, route, vp, theme) {
  await page.setViewportSize(vp);
  await page.emulateMedia({ colorScheme: theme });
  const response = await page.goto(`${BASE_URL}${route}`, {
    waitUntil: "networkidle",
    timeout: 25_000,
  });
  if (!response?.ok() || new URL(page.url()).pathname !== route)
    throw new Error(`${route} did not load (${response?.status() ?? "no response"})`);
  await page.evaluate((mode) => {
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, theme);
  return page.evaluate(collectOverflowIssues);
}

async function main() {
  const requireWeb = createRequire(new URL("../apps/web/package.json", import.meta.url));
  const { chromium } = requireWeb("@playwright/test");
  const browser = await chromium.launch({
    executablePath: process.argv[3],
  });
  const page = await browser.newPage();
  const failures = [];
  try {
    for (const route of ROUTES) {
      for (const vp of VIEWPORTS) {
        for (const theme of THEMES) {
          const issues = await auditPage(page, route, vp, theme);
          for (const item of issues) {
            failures.push(
              `${route} @ ${vp.width}x${vp.height} (${theme}): ${JSON.stringify(item)}`,
            );
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length > 0) {
    process.stderr.write(
      `UI truncation check failed (${failures.length}):\n${failures.join("\n")}\n`,
    );
    process.exit(1);
  }
  process.stdout.write(
    `UI truncation check passed (${ROUTES.length * VIEWPORTS.length * THEMES.length} matrix cells).\n`,
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`);
  process.exit(1);
});
