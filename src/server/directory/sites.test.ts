import { expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));
import { SITE_CONFIG } from "./sites";

it("fills both plans with directories that need no account", () => {
  const used = SITE_CONFIG.filter((site) => site.mode !== "off");
  expect(used).toHaveLength(587);
  expect(used.slice(0, 300).every((site) => site.access === "open")).toBe(true);
  expect(new Set(SITE_CONFIG.map((site) => site.domain)).size).toBe(
    SITE_CONFIG.length,
  );
});
