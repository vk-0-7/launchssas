import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as BadgeCheck from "~/server/badge-check";

const database = process.env.LAUNCH_TEST_DATABASE;
const pages = new Map<string, string>();
vi.mock("~/server/product-resource", () => ({
  readPublicResource: async (url: string) => {
    const html = pages.get(url);
    if (html === undefined) throw new Error("offline");
    return { url, contentType: "text/html", bytes: Buffer.from(html) };
  },
}));

describe.skipIf(!database)("badge verification", () => {
  let db: typeof Db;
  let badge: typeof BadgeCheck;
  const run = randomUUID().slice(0, 8);
  const maker = "bd-maker-" + run;
  const id = "bdlaunch" + run;
  const website = `https://${id}.example/`;
  const linked = `<a href="https://getlaunched.test/products/${id}?ref=badge">badge</a>`;

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://getlaunched.test");
    ({ db } = await import("~/server/db"));
    badge = await import("~/server/badge-check");
    await db.user.create({
      data: { id: maker, email: maker + "@example.com" },
    });
    await db.productLaunch.create({
      data: {
        id,
        userId: maker,
        name: id,
        tagline: "Badge",
        website,
        details: {},
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        published: true,
      },
    });
  });

  afterAll(async () => {
    await db?.productLaunch.deleteMany({ where: { id } });
    await db?.user.deleteMany({ where: { id: maker } });
    await db?.$disconnect();
  });

  const state = () =>
    db.productLaunch.findUniqueOrThrow({
      where: { id },
      select: { badgeVerifiedAt: true, badgeCheckedAt: true },
    });

  it("verifies only for the maker, and only when the link is there", async () => {
    pages.set(website, "<p>No badge</p>");
    expect(await badge.verifyBadge(id, "someone-else")).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await badge.verifyBadge(id, maker)).toEqual({
      ok: true,
      found: false,
    });
    expect((await state()).badgeVerifiedAt).toBeNull();
    pages.set(website, linked);
    expect(await badge.verifyBadge(id, maker)).toEqual({
      ok: true,
      found: true,
    });
    expect((await state()).badgeVerifiedAt).not.toBeNull();
  });

  it("re-checks weekly: keeps it while offline, drops it when removed", async () => {
    const later = Date.now() + 8 * 86_400_000;
    pages.delete(website);
    await badge.recheckBadges(50, later);
    expect((await state()).badgeVerifiedAt).not.toBeNull();
    pages.set(website, "<p>Gone</p>");
    // Offline pushed the next check a day out; two days later it runs.
    await badge.recheckBadges(50, later + 2 * 86_400_000);
    expect((await state()).badgeVerifiedAt).toBeNull();
  });
});
