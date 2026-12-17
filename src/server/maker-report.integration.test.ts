import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Notifications from "~/server/email-notifications";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";

const database = process.env.LAUNCH_TEST_DATABASE;
vi.mock("~/server/email", () => ({
  notificationSender: () => null,
  sendEmail: vi.fn(),
}));

describe.skipIf(!database)("weekly maker report", () => {
  let db: typeof Db;
  let notifications: typeof Notifications;
  const run = randomUUID().slice(0, 8);
  const maker = "rp-maker-" + run;
  const quiet = "rp-quiet-" + run;
  const fan = "rp-fan-" + run;
  const busy = "rpbusy" + run;
  const idle = "rpidle" + run;
  const muted = "rpmuted" + run;
  // Monday morning of a week far from other tests' data.
  const thisWeek = launchWeek(Date.UTC(2032, 2, 10));
  const now = thisWeek + 9 * 3_600_000;
  const week = thisWeek - WEEK_MS;
  const inWeek = new Date(week + 2 * 86_400_000);

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    notifications = await import("~/server/email-notifications");
    await db.user.createMany({
      data: [maker, quiet, fan].map((id) => ({
        id,
        email: id + "@example.com",
      })),
    });
    await notifications.setEmailPreferences(quiet, { reports: false });
    for (const [id, userId] of [
      [busy, maker],
      [idle, maker],
      [muted, quiet],
    ] as const) {
      await db.productLaunch.create({
        data: {
          id,
          userId,
          name: id,
          tagline: "Report",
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
          description: "Report",
          category: "Other",
          icon: "",
          tone: "orange",
          score: 12,
          launchedAt: new Date(week - 3 * WEEK_MS),
        },
      });
    }
    await db.productStat.createMany({
      data: [
        { productId: busy, day: inWeek, views: 30, clicks: 4 },
        {
          productId: busy,
          day: new Date(week + 86_400_000),
          views: 10,
          clicks: 1,
        },
        {
          productId: busy,
          day: new Date(week - 86_400_000),
          views: 20,
          clicks: 0,
        },
        // Outside last week: not counted.
        { productId: busy, day: new Date(thisWeek), views: 999, clicks: 99 },
        { productId: muted, day: inWeek, views: 50, clicks: 5 },
      ],
    });
    await db.productVote.create({
      data: { productId: busy, userId: fan, createdAt: inWeek },
    });
    await db.productComment.createMany({
      data: [
        { productId: busy, userId: fan, body: "Nice", createdAt: inWeek },
        { productId: busy, userId: maker, body: "Thanks", createdAt: inWeek },
      ],
    });
  });

  afterAll(async () => {
    const ids = [busy, idle, muted];
    await db?.emailNotification.deleteMany({
      where: { dedupeKey: { startsWith: `report:${week}:` } },
    });
    await db?.productLaunch.deleteMany({ where: { id: { in: ids } } });
    await db?.catalogListing.deleteMany({ where: { slug: { in: ids } } });
    await db?.user.deleteMany({ where: { id: { in: [maker, quiet, fan] } } });
    await db?.$disconnect();
  });

  it("queues one report per active maker with last week's numbers", async () => {
    const result = await notifications.queueMakerReports(now);
    expect(result.reason).toBeNull();
    const mine = await db.emailNotification.findUniqueOrThrow({
      where: { dedupeKey: `report:${week}:${maker}` },
    });
    expect(mine).toMatchObject({ kind: "report", productId: busy });
    expect(mine.payload).toEqual({
      week,
      lines: [
        {
          id: busy,
          views: 40,
          clicks: 5,
          votes: 1,
          comments: 1,
          previousViews: 20,
          score: 12,
        },
      ],
    });
    // Opted out: no report.
    expect(
      await db.emailNotification.count({
        where: { dedupeKey: `report:${week}:${quiet}` },
      }),
    ).toBe(0);
    // Once a week, and only early in the week.
    const again = await notifications.queueMakerReports(now);
    expect(
      await db.emailNotification.count({
        where: { dedupeKey: `report:${week}:${maker}` },
      }),
    ).toBe(1);
    expect(again.reason).toBeNull();
    expect(
      await notifications.queueMakerReports(now + 4 * 86_400_000),
    ).toMatchObject({ queued: 0, reason: "late" });
  });
});
