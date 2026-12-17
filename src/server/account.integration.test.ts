import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { db as Db } from "~/server/db";
import type * as Account from "~/server/account";
import type * as Engagement from "~/server/engagement";
import type * as Stats from "~/server/stats";
import { makerProfileSchema } from "~/lib/maker-profile";

const database = process.env.LAUNCH_TEST_DATABASE;

describe("profile fields", () => {
  const base = {
    name: " Sam ",
    bio: "",
    website: "",
    x: "",
    github: "",
    linkedin: "",
  };
  it("accepts bare links and rejects other sites", () => {
    const ok = makerProfileSchema.parse({ ...base, x: "x.com/sam" });
    expect(ok).toMatchObject({ name: "Sam", x: "https://x.com/sam" });
    for (const bad of [
      { x: "https://evil.example/x.com" },
      { github: "https://github.com.evil.example" },
      { website: "javascript:alert(1)" },
      { name: " " },
      { photo: "data:image/svg+xml;base64,AAAA" },
    ])
      expect(makerProfileSchema.safeParse({ ...base, ...bad }).success).toBe(
        false,
      );
  });
});

describe.skipIf(!database)("account", () => {
  let db: typeof Db;
  let account: typeof Account;
  let engagement: typeof Engagement;
  let stats: typeof Stats;
  const run = randomUUID().slice(0, 8);
  const leaver = "ac-leaver-" + run;
  const other = "ac-other-" + run;
  const mine = "acmine" + run;
  const theirs = "actheirs" + run;

  const launch = async (id: string, userId: string) => {
    await db.productLaunch.create({
      data: {
        id,
        userId,
        name: id,
        tagline: "Account",
        website: `https://${id}.example/`,
        details: {},
        logo: "",
        gallery: [],
        plan: "Free",
        total: 0,
        published: true,
      },
    });
    await db.catalogListing.create({
      data: {
        slug: id,
        kind: "product",
        name: id,
        website: `https://${id}.example/`,
        description: "",
        category: "Other",
        icon: "",
        tone: "",
        score: 0,
        launchedAt: new Date(Date.now() - 60_000),
      },
    });
  };
  const ad = (status: string, subscriptionId: string | null) =>
    db.adBooking.create({
      data: {
        userId: leaver,
        website: "https://ad.example/",
        name: "Ad",
        tagline: "",
        description: "",
        slot: "left",
        planIdentifier: "p",
        renewalConsentAt: new Date(),
        status,
        subscriptionId,
        checkoutId: "ac-co-" + randomUUID(),
      },
    });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    account = await import("~/server/account");
    engagement = await import("~/server/engagement");
    stats = await import("~/server/stats");
    for (const id of [leaver, other])
      await db.user.create({ data: { id, email: `${id}@example.com` } });
    await launch(mine, leaver);
    await launch(theirs, other);
  });
  afterAll(async () => {
    await db.catalogListing.deleteMany({
      where: { slug: { in: [mine, theirs] } },
    });
    await db.productLaunch.deleteMany({
      where: { userId: { in: [leaver, other] } },
    });
    await db.adBooking.deleteMany({ where: { userId: leaver } });
    await db.user.deleteMany({ where: { id: { in: [leaver, other] } } });
    vi.unstubAllEnvs();
  });

  it("saves a profile, converts the photo and can remove it", async () => {
    const png = await sharp({
      create: { width: 40, height: 20, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    const fields = {
      name: "Sam",
      bio: "Builds things",
      website: "",
      x: "",
      github: "",
      linkedin: "",
    };
    const photo = "data:image/png;base64," + png.toString("base64");
    expect(await account.saveProfile(leaver, { ...fields, photo })).toBe(true);
    const saved = await db.user.findUniqueOrThrow({
      where: { id: leaver },
      include: { makerProfile: true },
    });
    expect(saved.name).toBe("Sam");
    expect(saved.image).toContain(`/api/makers/${leaver}/avatar?v=`);
    expect(saved.makerProfile?.avatar).toMatch(/^data:image\/webp/);

    await account.saveProfile(leaver, { ...fields, bio: "New" });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: leaver } })).image,
    ).toBe(saved.image);
    expect(
      await account.saveProfile(leaver, {
        ...fields,
        photo: "data:image/png;base64,AAAA",
      }),
    ).toBe(false);
    await account.saveProfile(leaver, { ...fields, photo: null });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: leaver } })).image,
    ).toBeNull();
  });

  it("adds up only the maker's own numbers within the range", async () => {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    await db.productStat.createMany({
      data: [
        { productId: mine, day, views: 10, clicks: 3 },
        {
          productId: mine,
          day: new Date(day.getTime() - 20 * 86_400_000),
          views: 5,
          clicks: 1,
        },
        { productId: theirs, day, views: 99, clicks: 99 },
      ],
    });
    const week = await stats.makerAnalytics(leaver, 7);
    expect(week).toMatchObject({ views: 10, clicks: 3 });
    expect(week.days).toHaveLength(7);
    expect(week.days.at(-1)).toMatchObject({ views: 10, clicks: 3 });
    expect(await stats.makerAnalytics(leaver, 30)).toMatchObject({
      views: 15,
      clicks: 4,
    });
  });

  it("waits while money is moving", async () => {
    const pending = await ad("pending", null);
    expect(await account.deleteAccount(leaver)).toBe("payment_pending");
    await db.adBooking.delete({ where: { id: pending.id } });
    await db.productLaunch.update({
      where: { id: mine },
      data: { issue: "refunding" },
    });
    expect(await account.deleteAccount(leaver)).toBe("refund_due");
    await db.productLaunch.update({
      where: { id: mine },
      data: { issue: null },
    });
  });

  it("cancels ads first, then removes everything and fixes the counts", async () => {
    await ad("active", "sub-" + run);
    await ad("cancelled", "old-" + run);
    await engagement.setVote(theirs, leaver, true);
    await engagement.setVote(theirs, other, true);
    const first = await engagement.addComment(theirs, leaver, "Nice");
    await engagement.addComment(theirs, other, "Thanks");
    expect(first.ok).toBe(true);

    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    expect(
      await account.deleteAccount(leaver, () =>
        Promise.reject(new Error("offline")),
      ),
    ).toBe("ad_cancel_failed");
    expect(await db.user.count({ where: { id: leaver } })).toBe(1);

    const cancel = vi.fn(() => Promise.resolve());
    expect(await account.deleteAccount(leaver, cancel)).toBe("deleted");
    expect(cancel.mock.calls).toEqual([["sub-" + run]]);
    expect(await db.user.count({ where: { id: leaver } })).toBe(0);
    expect(await db.adBooking.count({ where: { userId: leaver } })).toBe(0);
    expect(await db.makerProfile.count({ where: { userId: leaver } })).toBe(0);
    expect(await db.catalogListing.count({ where: { slug: mine } })).toBe(0);
    expect(
      await db.catalogListing.findUnique({ where: { slug: theirs } }),
    ).toMatchObject({ score: 1, comments: 1 });
    expect(await db.productLaunch.count({ where: { id: theirs } })).toBe(1);
  });
});
