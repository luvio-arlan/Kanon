import fs from "node:fs";
import path from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { loginAsDemo } from "../support/demo-login";

interface DomFinding {
  rule: string;
  severity: "P0" | "P1" | "P2";
  target: string;
}

const AUDIT_SCRIPT = fs.readFileSync(path.resolve("e2e/sweep/dom-audit.browser.js"), "utf8");

const DEVICES = [
  { name: "375", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
  { name: "1440", viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
] as const;
const THEMES = ["light", "dark"] as const;
const REPORT = path.resolve("test-results/ux-sweep.md");
const SHOTS_DIR = process.env.KANON_SWEEP_SHOTS
  ? path.resolve("test-results/ux-sweep-shots")
  : null;

async function captureCell(page: Page, cell: Omit<Cell, "findings">) {
  if (!SHOTS_DIR) return;
  const slug = `${cell.route.replace(/[^a-z0-9]+/gi, "_")}-${cell.viewport}-${cell.theme}.png`;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({
    path: path.join(SHOTS_DIR, slug),
    fullPage: true,
    animations: "disabled",
  });
}

interface Cell {
  route: string;
  viewport: string;
  theme: string;
  findings: DomFinding[];
}

async function discoverRoutes(page: Page): Promise<string[]> {
  await page.getByRole("region", { name: "跟踪标的列表" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/thesis\//);
  const thesis = new URL(page.url()).pathname;
  const steps = [1, 2, 3, 4, 5].map((n) => `${thesis}?step=${n}`);
  return ["/", "/?view=table", ...steps, `${thesis}/present`, "/lab", "/sample/nvda"];
}

async function auditCell(page: Page, route: string): Promise<DomFinding[]> {
  await page.goto(route);
  await page.locator("main, [role=main], body").first().waitFor();
  await page
    .locator("h1")
    .first()
    .waitFor({ state: "attached", timeout: 5_000 })
    .catch(() => undefined);
  await page
    .waitForSelector("[data-quotes-pending]", { state: "detached", timeout: 5_000 })
    .catch(() => {});
  if (route === "/?view=table")
    await page
      .getByRole("button", { name: /选择对比/ })
      .first()
      .waitFor({ timeout: 8000 });
  if (route === "/") {
    await page.getByRole("region", { name: "跟踪标的列表" }).getByRole("link").first().waitFor();
  }
  if (route.endsWith("?step=3")) {
    await page.getByRole("table", { name: "两期财务对比" }).waitFor();
  }
  return page.evaluate<DomFinding[]>(AUDIT_SCRIPT);
}

function renderReport(cells: Cell[]): string {
  const byRule = new Map<string, { severity: string; hits: string[] }>();
  for (const c of cells) {
    for (const f of c.findings) {
      const entry = byRule.get(f.rule) ?? { severity: f.severity, hits: [] };
      entry.hits.push(`${c.route} @${c.viewport}/${c.theme}: ${f.target}`);
      byRule.set(f.rule, entry);
    }
  }
  const rows = [...byRule.entries()].sort(([, a], [, b]) => a.severity.localeCompare(b.severity));
  const body = rows.map(
    ([rule, e]) =>
      `## ${e.severity} ${rule} (${e.hits.length}, all in ux-sweep.json)\n${[...new Set(e.hits)]
        .slice(0, 15)
        .map((h) => `- ${h}`)
        .join("\n")}`,
  );
  return `# UX sweep — ${new Date().toISOString().slice(0, 10)}\n\n${cells.length} page states.\n\n${body.join("\n\n")}\n`;
}

async function auditManual(page: Page, record: (route: string) => Promise<void>) {
  await page.getByRole("button", { name: "全球/手动录入" }).click();
  const sheet = page.getByRole("dialog", { name: /全球财报录入/ });
  await expect(sheet.getByLabel("对 USD 汇率")).toBeVisible();
  await page.waitForFunction(() => !document.querySelector('[data-entering="true"]'));
  await expect.poll(() => sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await record("/research/manual");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
}

async function auditResearch(page: Page, viewport: string, theme: string, cells: Cell[]) {
  const record = async (route: string) => {
    const cell = {
      route,
      viewport,
      theme,
      findings: await page.evaluate<DomFinding[]>(AUDIT_SCRIPT),
    };
    await captureCell(page, cell);
    cells.push(cell);
  };
  await auditManual(page, record);
  const panel = page.getByRole("region", { name: "对比期间" });
  const center = async () =>
    panel.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await center();
  await record("/research/annual");
  await panel.getByRole("radio", { name: "单季同比" }).click();
  await center();
  await record("/research/yoy");
  await panel.getByRole("radio", { name: "单季环比" }).click();
  await panel.getByRole("button", { name: "追问这两期" }).click();
  const input = page.getByLabel("投委会质询问题");
  await expect(input).toHaveValue(/对比.*Q[1-4].*与.*Q[1-4]/);
  await input.press("Enter");
  const answer = page.getByRole("region", { name: "对话" });
  await expect(answer.getByRole("table", { name: "两期财务对比" })).toBeVisible();
  await expect(answer.getByText("本地测算", { exact: true })).toBeInViewport();
  await expect
    .poll(() =>
      answer.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + 28, r.top + 28);
        return hit && el.contains(hit);
      }),
    )
    .toBe(true);
  await page.waitForFunction(
    () => !document.querySelector('[data-entering="true"],[data-exiting="true"]'),
  );
  await record("/research/ask");
}

async function sweepDevice(
  browser: Browser,
  device: (typeof DEVICES)[number],
  routes: readonly string[],
): Promise<Cell[]> {
  const cells: Cell[] = [];
  for (const theme of THEMES) {
    const { name, ...options } = device;
    const context = await browser.newContext({
      ...options,
      colorScheme: theme,
      reducedMotion: SHOTS_DIR ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
    await loginAsDemo(page);
    for (const route of routes) {
      const findings = await auditCell(page, route);
      await captureCell(page, { route, viewport: name, theme });
      cells.push({ route, viewport: name, theme, findings });
      if (route.endsWith("?step=3")) await auditResearch(page, name, theme, cells);
    }
    await context.close();
  }
  return cells;
}

test("ux sweep: every route × device × theme", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await loginAsDemo(page);
  const routes = await discoverRoutes(page);
  const cells: Cell[] = [];
  for (const device of DEVICES) cells.push(...(await sweepDevice(browser, device, routes)));
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, renderReport(cells), "utf8");
  fs.writeFileSync(REPORT.replace(/\.md$/, ".json"), JSON.stringify(cells, null, 2), "utf8");
  const blocking = cells.flatMap((c) => c.findings.filter((f) => f.severity !== "P2"));
  expect(blocking, `P0/P1 findings — see ${REPORT}`).toEqual([]);
});
