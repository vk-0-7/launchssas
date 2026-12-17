import { expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/product-resource", () => ({ readPublicResource: vi.fn() }));
const { pageLinksToLaunch, websiteRel } = await import("./badge-check");

const site = "https://getlaunched.online";
const page = "https://maker.example/";

it("finds the badge link to this launch", () => {
  const html = `<footer><a href="https://www.getlaunched.online/products/abc123?ref=badge" target="_blank" rel="noopener"><img src="https://getlaunched.online/api/products/abc123/badge"></a></footer>`;
  expect(pageLinksToLaunch(html, page, "abc123", site)).toBe(true);
});

it("ignores other launches, other sites, nofollow links and bare images", () => {
  for (const html of [
    `<a href="https://getlaunched.online/products/other">x</a>`,
    `<a href="https://getlaunched.online.evil.example/products/abc123">x</a>`,
    `<a rel="nofollow" href="https://getlaunched.online/products/abc123">x</a>`,
    `<img src="https://getlaunched.online/api/products/abc123/badge">`,
    `<a href="/products/abc123">relative to the maker's own site</a>`,
  ])
    expect(pageLinksToLaunch(html, page, "abc123", site)).toBe(false);
});

it("follows paid launches and free ones with a verified badge", () => {
  expect(websiteRel({ plan: "Premium", badgeVerifiedAt: null })).toBe(
    "noopener",
  );
  expect(websiteRel({ plan: "Free", badgeVerifiedAt: new Date() })).toBe(
    "noopener",
  );
  expect(websiteRel({ plan: "Free", badgeVerifiedAt: null })).toBe(
    "nofollow noopener",
  );
});
