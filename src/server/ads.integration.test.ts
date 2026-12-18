import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { db as Db } from "~/server/db";
import type * as Ads from "~/server/ads";

const database = process.env.LAUNCH_TEST_DATABASE;
const session = vi.fn();
vi.mock("~/lib/auth", () => ({ auth: { api: { getSession: session } } }));

describe.skipIf(!database)("ad stats and editing", () => {
  let db: typeof Db;
  let ads: typeof Ads;
  const run = randomUUID().slice(0, 8);
  const owner = "ad-owner-" + run;
  const other = "ad-other-" + run;
  const running = "adrun" + run;
  const ended = "adend" + run;
  const failed = "adfail" + run;
  const day = 24 * 60 * 60 * 1000;

  const booking = (id: string, extra: object = {}) => ({
    id,
    userId: owner,
    website: "https://ad-" + run + ".example/",
    name: "Old name",
    tagline: "Old tagline",
    description: "",
    slot: "left",
    planIdentifier: "weekly",
    renewalConsentAt: new Date(),
    ...extra,
  });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    ads = await import("~/server/ads");
    await db.user.createMany({
      data: [owner, other].map((id) => ({ id, email: id + "@example.com" })),
    });
    await db.adBooking.createMany({
      data: [
        booking(running, {
          status: "active",
          paidUntil: new Date(Date.now() + 3 * day),
        }),
        booking(ended, {
          status: "cancelled",
          paidUntil: new Date(Date.now() - day),
        }),
        booking(failed, { status: "checkout_failed" }),
      ],
    });
  });
  afterAll(async () => {
    if (!db) return;
    await db.adBooking.deleteMany({ where: { userId: owner } });
    await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
  });

  it("counts views and clicks only while an ad runs", async () => {
    expect(await ads.recordAdStat(running, "view")).toBe(true);
    expect(await ads.recordAdStat(running, "view")).toBe(true);
    expect(await ads.recordAdStat(running, "click")).toBe(true);
    expect(await ads.recordAdStat(ended, "view")).toBe(false);
    expect(await ads.recordAdStat(failed, "view")).toBe(false);
    // An older day: in the all-time totals, outside the last week.
    await db.adStat.create({
      data: {
        adId: running,
        day: new Date(Date.now() - 20 * day),
        views: 5,
        clicks: 1,
      },
    });
    const ad = await db.adBooking.findUniqueOrThrow({
      where: { id: running },
      select: { id: true, paidUntil: true },
    });
    const stats = (await ads.adStats([ad])).get(running)!;
    expect(stats).toMatchObject({
      views: 7,
      clicks: 2,
      week: { views: 2, clicks: 1 },
      paidWeek: { views: 2, clicks: 1 },
    });
    expect(stats.days).toHaveLength(14);
    expect(stats.days.at(-1)).toMatchObject({ views: 2, clicks: 1 });
    const endedStats = (
      await ads.adStats([{ id: ended, paidUntil: new Date(Date.now() - day) }])
    ).get(ended)!;
    expect(endedStats.paidWeek).toBeNull();
  });

  it("doesn't count the advertiser's own visits", async () => {
    const { POST } = await import("~/app/api/ads/[id]/track/route");
    const hit = () =>
      POST(
        new Request(`http://localhost/api/ads/${running}/track?event=click`, {
          method: "POST",
          headers: { "user-agent": "Mozilla/5.0" },
        }),
        { params: Promise.resolve({ id: running }) },
      );
    const clicks = async () =>
      (
        await db.adStat.aggregate({
          where: { adId: running },
          _sum: { clicks: true },
        })
      )._sum.clicks;
    const before = await clicks();
    session.mockResolvedValueOnce({ user: { id: owner } });
    expect((await hit()).status).toBe(204);
    expect(await clicks()).toBe(before);
    session.mockResolvedValueOnce({ user: { id: other } });
    await hit();
    session.mockResolvedValueOnce(null);
    await hit();
    expect(await clicks()).toBe(before! + 2);
  });

  it("lets only the owner edit, without touching billing", async () => {
    const logo =
      "data:image/webp;base64," +
      (
        await sharp({
          create: { width: 600, height: 600, channels: 3, background: "#f00" },
        })
          .webp()
          .toBuffer()
      ).toString("base64");
    const edit = {
      website: "https://new-" + run + ".example/",
      name: "New name",
      tagline: "New tagline",
      description: "More",
      slot: "right" as const,
      logo,
    };
    expect(await ads.updateAd(other, running, edit)).toMatchObject({
      ok: false,
      status: 404,
    });
    expect(await ads.updateAd(owner, failed, edit)).toMatchObject({
      ok: false,
      status: 409,
    });
    expect(
      await ads.updateAd(owner, running, {
        ...edit,
        logo: "data:image/webp;base64,AAAA",
      }),
    ).toMatchObject({ ok: false, status: 400 });
    expect(await ads.updateAd(owner, running, edit)).toEqual({ ok: true });
    const saved = await db.adBooking.findUniqueOrThrow({
      where: { id: running },
    });
    expect(saved).toMatchObject({
      name: "New name",
      website: edit.website,
      slot: "right",
      status: "active",
      previewImage: null,
    });
    expect(saved.editedAt).not.toBeNull();
    const size = await sharp(
      Buffer.from(saved.logo!.split(",")[1]!, "base64"),
    ).metadata();
    expect(size.width).toBe(256);
  });

  it("lists ads for the admin with their numbers", async () => {
    const { rows } = await ads.listAds("all", 1, 500);
    const mine = rows.filter((row) => row.userId === owner);
    expect(mine.map((row) => row.id).sort()).toEqual([ended, running].sort());
    expect(mine.find((row) => row.id === running)!.stats.views).toBe(7);
    const live = await ads.listAds("running", 1, 500);
    expect(live.rows.some((row) => row.id === ended)).toBe(false);
  });
});
