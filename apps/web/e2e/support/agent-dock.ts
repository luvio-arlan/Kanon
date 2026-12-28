import type { Page } from "@playwright/test";

export const agentDock = (page: Page) => page.getByRole("complementary", { name: /投研 Agent/ });
