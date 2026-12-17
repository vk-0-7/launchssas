import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Collections from "~/server/collections";
import type * as Follows from "~/server/follows";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("collections and follows", () => {
  let db: typeof Db;
  let collections: typeof Collections;
  let follows: typeof Follows;
  const run = randomUUID().slice(0, 8);
  const maker = "cl-maker-" + run;
  const fan = "cl-fan-" + run;
  const other = "cl-other-" + run;
  const live = "cllive" + run;
  const next = "clnext" + run;

  const launch = (id: string, published: boolean) =>
    db.productLaunch.create({
      data: {
        id,
        userId: maker,
        name: id,
        tagline: "Lists",
        website: `https://${id}.example/`,
        details: {},
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        published,
      },
    });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    collections = await import("~/server/collections");
    follows = await import("~/server/follows");
    await db.user.createMany({
      data: [maker, fan, other].map((id) => ({
        id,
        email: id + "@example.com",
        name: id,
      })),
    });
    await launch(live, true);
    await db.catalogListing.create({
      data: {
        slug: live,
        kind: "product",
        name: live,
        website: `https://${live}.example/`,
        description: "Lists",
        category: "Other",
        icon: "",
        tone: "orange",
        score: 3,
        launchedAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await db?.productLaunch.deleteMany({ where: { id: { in: [live, next] } } });
    await db?.catalogListing.deleteMany({
      where: { slug: { in: [live, next] } },
    });
    await db?.user.deleteMany({ where: { id: { in: [maker, fan, other] } } });
    await db?.$disconnect();
  });

  it("saves to one Saved list, made on first use", async () => {
    const [a, b] = await Promise.all([
      collections.savedCollection(fan),
      collections.savedCollection(fan),
    ]);
    expect(a.id).toBe(b.id);
    expect(await collections.setInCollection(fan, "saved", live, true)).toEqual(
      { ok: true },
    );
    await collections.setInCollection(fan, "saved", live, true);
    const [saved] = await collections.myCollections(fan, live);
    expect(saved).toMatchObject({ name: "Saved", count: 1, has: true });
    // Saved can't be shared or deleted.
    expect(
      await collections.updateCollection(fan, a.id, { public: true }),
    ).toBe(false);
    expect(await collections.deleteCollection(fan, a.id)).toBe(false);
  });

  it("shows private lists to their owner only, public ones to all", async () => {
    const list = (await collections.createCollection(fan, {
      name: "AI picks",
      description: "",
      public: false,
    }))!;
    await collections.setInCollection(fan, list.id, live, true);
    expect(
      await collections.setInCollection(other, list.id, live, true),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await collections.loadCollection(list.id, other)).toBeNull();
    expect((await collections.loadCollection(list.id, fan))!.rows).toHaveLength(
      1,
    );
    await collections.updateCollection(fan, list.id, { public: true });
    const shared = await collections.loadCollection(list.id);
    expect(shared).toMatchObject({ name: "AI picks", public: true });
    expect(shared!.rows.map((r) => r.slug)).toEqual([live]);
  });

  it("tells followers when the maker publishes a new launch", async () => {
    expect(await follows.setFollow(maker, maker, true)).toBe(false);
    expect(await follows.setFollow(fan, maker, true)).toBe(true);
    expect(await follows.followState(maker, fan)).toEqual({
      followers: 1,
      following: true,
    });
    const { publishWith } = await import("~/server/publish");
    await launch(next, false);
    await db.$transaction((tx) => publishWith(tx, next));
    expect(
      await db.notification.findMany({
        where: { productId: next },
        select: { userId: true, type: true, actorId: true },
      }),
    ).toEqual([{ userId: fan, type: "launch", actorId: maker }]);
    await follows.setFollow(fan, maker, false);
    expect((await follows.followState(maker, fan)).following).toBe(false);
  });
});
