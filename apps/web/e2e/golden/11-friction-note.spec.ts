import { expect, type Page, type Request, test } from "@playwright/test";
import { createAuthenticatedContext, GOLDEN_ACTORS } from "../support/actors";
import { readSharedState } from "../support/fixtures";
import { untilShown } from "../support/page-takeover";

interface FeedbackPayload {
  route: string;
  body: string;
  context: {
    thesisId: string | null;
    step: number | null;
    buildId: string;
    viewport: { width: number; height: number };
  };
}

async function submitNote(page: Page, text: string, submit: () => Promise<void>) {
  const box = page.getByRole("textbox", { name: "记一笔" });
  await expect(box).toBeFocused();
  await box.fill(text);
  const [request] = await Promise.all([
    page.waitForRequest((req: Request) => req.url().endsWith("/api/feedback")),
    page.waitForResponse((res) => res.url().endsWith("/api/feedback") && res.status() === 201),
    submit(),
  ]);
  await expect(page.getByText("已记下")).toBeVisible();
  await expect(box).toBeHidden();
  return request.postDataJSON() as FeedbackPayload;
}

test.describe
  .serial("11 · Friction Note (记一笔)", () => {
    test("captures route, thesis, step, build and viewport from the shortcut and the palette", async ({
      browser,
      baseURL,
    }) => {
      if (!baseURL) throw new Error("baseURL required");
      const thesisId = readSharedState().nvdaThesisId;
      if (!thesisId) throw new Error("Missing nvdaThesisId");
      const owner = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
      const page = await owner.context.newPage();
      const viewport = page.viewportSize();

      await page.goto(`/thesis/${thesisId}?step=4`);
      const note = page.getByRole("textbox", { name: "记一笔" });
      await untilShown(() => page.keyboard.press("ControlOrMeta+Shift+E"), note);
      const fromShortcut = await submitNote(page, "估值表切换卡顿", () =>
        page.keyboard.press("ControlOrMeta+Enter"),
      );
      expect(fromShortcut.route).toBe(`/thesis/${thesisId}`);
      expect(fromShortcut.body).toBe("估值表切换卡顿");
      expect(fromShortcut.context).toMatchObject({ thesisId, step: 4 });
      expect(fromShortcut.context.buildId.length).toBeGreaterThan(0);
      expect(fromShortcut.context.viewport).toEqual(viewport);

      await page.goto("/");
      const search = page.getByPlaceholder("搜索标的、术语或快捷操作...");
      await untilShown(() => page.keyboard.press("ControlOrMeta+k"), search);
      await search.fill("记一笔");
      await page.keyboard.press("Enter");
      const fromPalette = await submitNote(page, "搜索框没有清除按钮", () =>
        page.getByRole("button", { name: "保存", exact: true }).click(),
      );
      expect(fromPalette.route).toBe("/");
      expect(fromPalette.context).toMatchObject({ thesisId: null, step: null });

      await owner.context.close();
    });
  });

function hidePage(page: Page) {
  return page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

test.describe("11 · Usage counters", () => {
  test("counts the canvas view and a palette pick when the page is hidden", async ({
    browser,
    baseURL,
  }) => {
    if (!baseURL) throw new Error("baseURL required");
    const thesisId = readSharedState().nvdaThesisId;
    if (!thesisId) throw new Error("Missing nvdaThesisId");
    const owner = await createAuthenticatedContext(browser, baseURL, GOLDEN_ACTORS.owner);
    const page = await owner.context.newPage();

    await page.goto(`/thesis/${thesisId}?step=2`);
    const search = page.getByPlaceholder("搜索步骤、标的或术语...");
    await untilShown(() => page.keyboard.press("ControlOrMeta+k"), search);
    await search.fill("记一笔");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "记一笔" })).toBeFocused();
    await page.keyboard.press("Escape");

    const [request, response] = await Promise.all([
      page.waitForRequest((req: Request) => req.url().endsWith("/api/telemetry/usage")),
      page.waitForResponse((res) => res.url().endsWith("/api/telemetry/usage")),
      hidePage(page),
    ]);
    expect(response.status()).toBe(202);
    const { events } = request.postDataJSON() as {
      events: { kind: string; name: string; count: number }[];
    };
    expect(request.postData()).not.toContain(thesisId);
    expect(events).toEqual(
      expect.arrayContaining([
        { kind: "view", name: "/thesis/[id]?step=2", count: 1 },
        { kind: "action", name: "cmd:friction-note", count: 1 },
      ]),
    );

    await owner.context.close();
  });
});
