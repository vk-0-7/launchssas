import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import type { db as Db } from "~/server/db";
import type * as Relaunch from "~/server/relaunch";

const database = process.env.LAUNCH_TEST_DATABASE;
const DAY = 86_400_000;

describe.skipIf(!database)("relaunches", () => {
  let db: typeof Db;
  let relaunch: typeof Relaunch;
  const run = randomUUID().slice(0, 8);
  const [owner, co, stranger] = ["owner", "co", "stranger"].map(
    (who) => `rl-${who}-${run}`,
  ) as [string, string, string];
  const first = "rlfirst" + run;
  const site = `https://rl${run}.example`;
  // Weeks far from other tests' data (see schedule.integration.test.ts).
  const launched = launchWeek(Date.UTC(2031, 0, 8));
  const tooSoon = launched + 10 * DAY;
  const later = launched + 40 * DAY;
  const pick = (now: number) =>
    new Date(launchWeek(now) + WEEK_MS).toISOString().slice(0, 10);
  const input = (plan: "Free" | "Premium", now: number) => ({
    whatsNew: "A rebuilt editor, dark mode and a new iOS app.",
    plan,
    week: pick(now),
  });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    relaunch = await import("~/server/relaunch");
    await db.user.createMany({
      data: [owner, co, stranger].map((id) => ({
        id,
        email: id + "@example.com",
        name: id,
      })),
    });
    await db.productLaunch.create({
      data: {
        id: first,
        userId: owner,
        name: "Relaunchly",
        tagline: "Version one",
        website: site,
        details: { category: "Security & privacy", description: "v1" },
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        published: true,
        coMakers: {
          create: {
            email: co + "@example.com",
            userId: co,
            acceptedAt: new Date(),
          },
        },
      },
    });
    await db.catalogListing.create({
      data: {
        slug: first,
        kind: "product",
        name: "Relaunchly",
        website: site,
        description: "Version one",
        category: "Security & privacy",
        icon: "",
        tone: "orange",
        score: 7,
        launchedAt: new Date(launched),
      },
    });
  });

  afterAll(async () => {
    const ids = (
      await db.productLaunch.findMany({
        where: { userId: { in: [owner, co, stranger] } },
        select: { id: true },
      })
    ).map((row) => row.id);
    await db.catalogListing.deleteMany({ where: { slug: { in: ids } } });
    await db.productLaunch.updateMany({
      where: { id: { in: ids } },
      data: { relaunchOfId: null },
    });
    await db.productCoMaker.deleteMany({ where: { productId: { in: ids } } });
    await db.productLaunch.deleteMany({ where: { id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: [owner, co, stranger] } } });
  });

  it("lets only the makers relaunch, a month after going live", async () => {
    expect(await relaunch.relaunchStatus(first, stranger, later)).toEqual({
      ok: false,
      reason: "not_maker",
    });
    const soon = await relaunch.relaunchStatus(first, owner, tooSoon);
    expect(soon).toEqual({
      ok: false,
      reason: "too_soon",
      availableAt: new Date(launched + 30 * DAY),
    });
    expect(relaunch.relaunchMessage(soon)).toMatch(/30 days/);
    expect(await relaunch.relaunchStatus(first, co, later)).toMatchObject({
      ok: true,
    });
    expect(
      await relaunch.createRelaunch(
        first,
        stranger,
        input("Free", later),
        later,
      ),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      await relaunch.createRelaunch(
        first,
        owner,
        input("Free", tooSoon),
        tooSoon,
      ),
    ).toMatchObject({ ok: false, status: 409 });
  });

  it("holds a paid relaunch until payment, then hands the website over", async () => {
    const paid = await relaunch.createRelaunch(
      first,
      owner,
      input("Premium", later),
      later,
    );
    expect(paid).toMatchObject({ ok: true, paid: true });
    if (!paid.ok) return;
    const pending = await db.productLaunch.findUniqueOrThrow({
      where: { id: paid.id },
    });
    expect(pending).toMatchObject({
      published: false,
      relaunchOfId: first,
      website: site,
      name: "Relaunchly",
      plan: "Premium",
      total: 499,
      whatsNew: "A rebuilt editor, dark mode and a new iOS app.",
    });
    // The old launch is still the live one until the payment arrives.
    expect(
      (await db.productLaunch.findUniqueOrThrow({ where: { id: first } }))
        .supersededAt,
    ).toBeNull();

    const { publish } = await import("~/server/publish");
    await publish(paid.id);
    expect(
      (await db.productLaunch.findUniqueOrThrow({ where: { id: first } }))
        .supersededAt,
    ).not.toBeNull();
    // The relaunch starts from zero upvotes on its own page and week.
    expect(
      await db.catalogListing.findUniqueOrThrow({ where: { slug: paid.id } }),
    ).toMatchObject({ score: 0, kind: "upcoming-product" });
    expect(await relaunch.relaunchLinks(first)).toMatchObject({
      previous: null,
      next: { id: paid.id },
    });
    expect(await relaunch.relaunchLinks(paid.id)).toMatchObject({
      previous: { id: first, launchedAt: new Date(launched) },
      next: null,
    });

    // The old launch can't be relaunched again, and nobody else can take
    // the website.
    expect(await relaunch.relaunchStatus(first, owner, later)).toEqual({
      ok: false,
      reason: "relaunched",
    });
    const { findBlockingLaunch } = await import("~/server/publish");
    const key = pending.siteKey;
    const blocking = await db.$transaction((tx) =>
      findBlockingLaunch(tx, key, stranger),
    );
    expect(blocking).toEqual({ id: paid.id, published: true });
  });

  it("lets a co-maker relaunch the newest launch for free", async () => {
    const newest = await db.productLaunch.findFirstOrThrow({
      where: { relaunchOfId: first },
      select: { id: true },
    });
    const now = launched + 200 * DAY;
    // The relaunch's own go-live date starts its cooldown.
    await db.catalogListing.update({
      where: { slug: newest.id },
      data: { kind: "product", launchedAt: new Date(launched + 100 * DAY) },
    });
    const free = await relaunch.createRelaunch(
      newest.id,
      co,
      input("Free", now),
      now,
    );
    expect(free).toMatchObject({ ok: true, paid: false });
    if (!free.ok) return;
    expect(
      await db.productLaunch.findUniqueOrThrow({ where: { id: free.id } }),
    ).toMatchObject({ userId: co, published: true, relaunchOfId: newest.id });
    // The team carried over: the old owner is now an accepted co-maker.
    expect(
      await db.productCoMaker.findMany({
        where: { productId: free.id },
        select: { userId: true, acceptedAt: true },
      }),
    ).toEqual([{ userId: owner, acceptedAt: expect.any(Date) }]);
    expect(
      (await db.productLaunch.findUniqueOrThrow({ where: { id: newest.id } }))
        .supersededAt,
    ).not.toBeNull();
  });

  it("validates the note", () => {
    expect(
      relaunch.relaunchInput.safeParse({ whatsNew: "short", plan: "Free" })
        .success,
    ).toBe(false);
    expect(
      relaunch.relaunchInput.safeParse({
        whatsNew: "x".repeat(30),
        plan: "Bundle",
      }).success,
    ).toBe(false);
  });
});
