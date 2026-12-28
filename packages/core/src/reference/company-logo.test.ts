import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveCompanyLogoPath } from "./company-logo";
import { COMPANY_LOGO_INDEX } from "./company-logo-index";

const PUBLIC_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../apps/web/public",
);

describe("resolveCompanyLogoPath", () => {
  it("resolves the seeded companies regardless of case and padding", () => {
    expect(resolveCompanyLogoPath("NVDA")).toBe("/logos/nvidia.svg");
    expect(resolveCompanyLogoPath(" mu ")).toBe("/logos/micron.svg");
    expect(resolveCompanyLogoPath("TSM")).toBe("/logos/tsmc.svg");
  });

  it("returns null for an unknown ticker instead of a lookalike mark", () => {
    expect(resolveCompanyLogoPath("ZZZZ")).toBeNull();
    expect(resolveCompanyLogoPath("")).toBeNull();
  });

  it("ships a script-free file for every indexed ticker", () => {
    for (const pair of COMPANY_LOGO_INDEX.trim().split(/\s+/)) {
      const logo = resolveCompanyLogoPath(pair.split("=")[0] ?? "");
      expect(logo, pair).not.toBeNull();
      const svg = fs.readFileSync(path.join(PUBLIC_DIR, logo ?? ""), "utf8");
      expect(svg, pair).toMatch(/^<svg xmlns/);
      expect(svg, pair).not.toMatch(/<script|on\w+=|href="http/i);
    }
  });
});
