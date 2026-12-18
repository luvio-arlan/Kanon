import fs from "node:fs";
import path from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { readDemoAccount } from "../support/fixtures";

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
  await page.screenshot({ path: path.join(SHOTS_DIR, slug), fullPage: true });
}

interface Cell {
  route: string;
  viewport: string;
  theme: string;
  findings: DomFinding[];
}

async function loginAsDemo(page: Page) {
  const demo = readDemoAccount();
  await page.goto("/login");
  await page.getByLabel("手机号").fill(demo.phone.replace(/^\+86/, ""));
  await page.getByPlaceholder("输入登录密码").fill(demo.password);
  await page.getByRole("button", { name: "进入工作台" }).click();
  await expect(page.getByRole("region", { name: "跟踪标的列表" })).toBeVisible();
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
    .waitForSelector("[data-quotes-pending]", { state: "detached", timeout: 5_000 })
    .catch(() => {});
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
