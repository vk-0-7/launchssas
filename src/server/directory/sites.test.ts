import { expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));
import { FREE_DIRECTORIES } from "~/config/free-directories";
import { SITE_CONFIG, sitesForOrder } from "./sites";

it("fills both plans with directories that need no account", () => {
  const used = SITE_CONFIG.filter((site) => site.mode !== "off");
  expect(used).toHaveLength(861);
  expect(used.slice(0, 250).every((site) => site.access === "open")).toBe(true);
  expect(new Set(SITE_CONFIG.map((site) => site.domain)).size).toBe(
    SITE_CONFIG.length,
  );
});

it("gives free orders the hand-picked quick directories first", () => {
  const sites = SITE_CONFIG.filter((site) => site.mode !== "off").map(
    (site) => ({ ...site, successes: 1, failures: 0 }),
  );
  // Every pick is an open form in the list.
  const byDomain = new Map(SITE_CONFIG.map((site) => [site.domain, site]));
  for (const domain of FREE_DIRECTORIES)
    expect(byDomain.get(domain)).toMatchObject({
      access: "open",
      mode: "auto",
    });
  const free = sitesForOrder(sites, 0);
  expect(free.slice(0, 20).map((site) => site.domain)).toEqual(
    FREE_DIRECTORIES.slice(0, 20),
  );
  expect(free.every((site) => site.access === "open")).toBe(true);
  // One that starts failing drops behind the others.
  const failing = sites.map((site) =>
    site.domain === FREE_DIRECTORIES[0] ? { ...site, failures: 5 } : site,
  );
  const reordered = sitesForOrder(failing, 0).map((site) => site.domain);
  expect(reordered[0]).toBe(FREE_DIRECTORIES[1]);
  expect(reordered.indexOf(FREE_DIRECTORIES[0]!)).toBeGreaterThan(
    FREE_DIRECTORIES.length,
  );
  // Paid orders are unchanged.
  expect(sitesForOrder(sites, 9900)).toBe(sites);
});
