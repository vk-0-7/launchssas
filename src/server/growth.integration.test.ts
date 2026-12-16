import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { db as Db } from "~/server/db";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("edits, reports, stats, profiles and badges", () => {
  let db: typeof Db;
  const run = randomUUID().slice(0, 8);
  const maker = "gr-maker-" + run;
  const fan = "gr-fan-" + run;
  const adminId = "gr-admin-" + run;
  const users = [maker, fan, adminId];
  const live = "grlive" + run;
  const other = "grother" + run;
  const pending = "grpend" + run;
  let logo = "";

  const webp = async (size: number, color: string, w = size) =>
    "data:image/webp;base64," +
    (
      await sharp({
        create: { width: w, height: size, channels: 3, background: color },
      })
        .webp()
        .toBuffer()
    ).toString("base64");

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    logo = await webp(256, "#ff0000");
    await db.user.createMany({
      data: users.map((id) => ({
        id,
        email: id + "@example.com",
        name: id === maker ? "Priya Maker" : id,
      })),
    });
    const base = {
      userId: maker,
      tagline: "Old tagline",
      details: { category: "Productivity" },
      logo,
      gallery: [],
      plan: "Free",
      total: 0,
    };
    await db.productLaunch.createMany({
      data: [
        {
          ...base,
          id: live,
          name: "Live " + run,
          website: `https://${live}.example/`,
          published: true,
        },
        {
          ...base,
          id: other,
          name: "Other " + run,
          website: `https://${other}.example/`,
          published: true,
        },
        {
          ...base,
          id: pending,
          name: "Pending " + run,
          website: `https://${pending}.example/`,
        },
      ],
    });
    // Both launched in an old, finished week; "live" finished #2.
    const week = new Date(Date.UTC(2020, 0, 7));
    await db.catalogListing.createMany({
      data: [live, other].map((slug, index) => ({
        slug,
        kind: "product",
        name: slug,
        website: `https://${slug}.example/`,
        description: "Old tagline",
        category: "Productivity",
        icon: logo,
        tone: "orange",
        score: index === 0 ? 5 : 9,
        launchedAt: week,
      })),
    });
  });

  afterAll(async () => {
    await db.productLaunch.deleteMany({ where: { userId: maker } });
    await db.catalogListing.deleteMany({
      where: { slug: { in: [live, other] } },
    });
    await db.adminAction.deleteMany({ where: { adminId } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("lets only the maker edit, keeps unchanged images and updates the listing", async () => {
    const { editLaunch } = await import("~/server/launch-edit");
    const shot = await webp(400, "#00ff00", 640);
    const input = {
      name: "Renamed " + run,
      tagline: "New tagline",
      logo,
      gallery: [shot],
      details: {
        description: "Now better",
        category: "AI",
        pricing: "Free",
        audience: "",
        tech: "",
        social: "",
        video: "",
      },
    };
    expect(await editLaunch(live, fan, input)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await editLaunch(live, maker, { ...input, logo: shot })).toEqual({
      ok: false,
      reason: "bad_image",
    });
    expect(await editLaunch(live, maker, input)).toEqual({ ok: true });
    const saved = await db.productLaunch.findUniqueOrThrow({
      where: { id: live },
    });
    expect(saved).toMatchObject({
      name: "Renamed " + run,
      tagline: "New tagline",
      website: `https://${live}.example/`,
    });
    expect(saved.logo).toBe(logo);
    expect(saved.gallery).toHaveLength(1);
    expect(saved.editedAt).not.toBeNull();
    const listing = await db.catalogListing.findUniqueOrThrow({
      where: { slug: live },
    });
    expect(listing).toMatchObject({
      name: "Renamed " + run,
      description: "New tagline",
      category: "AI",
      pricing: "Free",
    });
    await db.productLaunch.update({
      where: { id: pending },
      data: { issue: "refunded" },
    });
    expect(await editLaunch(pending, maker, input)).toEqual({
      ok: false,
      reason: "locked",
    });
  });

  it("files reports once, never on your own content, and closes them when acted on", async () => {
    const { reportContent } = await import("~/server/reports");
    const admin = await import("~/server/admin");
    const comment = await db.productComment.create({
      data: { productId: live, userId: fan, body: "spam spam" },
    });
    await db.catalogListing.update({
      where: { slug: live },
      data: { comments: 1 },
    });
    const launchReport = {
      targetType: "launch" as const,
      targetId: live,
      reason: "broken" as const,
      details: "404",
    };
    expect(await reportContent(fan, launchReport)).toEqual({
      ok: true,
      duplicate: false,
    });
    expect(await reportContent(fan, launchReport)).toEqual({
      ok: true,
      duplicate: true,
    });
    expect(await reportContent(maker, launchReport)).toEqual({
      ok: false,
      reason: "own_content",
    });
    expect(
      await reportContent(fan, { ...launchReport, targetId: pending }),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await reportContent(maker, {
        targetType: "comment",
        targetId: comment.id,
        reason: "spam",
        details: "",
      }),
    ).toEqual({ ok: true, duplicate: false });

    const open = await admin.listReports("open", 1);
    const mine = open.rows.filter((row) => row.product.id === live);
    expect(mine).toHaveLength(2);
    expect(
      mine.find((row) => row.targetType === "comment")!.comment!.body,
    ).toBe("spam spam");

    await admin.removeComment(adminId, comment.id);
    const afterDelete = await db.productReport.findFirstOrThrow({
      where: { targetId: comment.id },
    });
    expect(afterDelete.status).toBe("resolved");
    const launchRow = await db.productReport.findFirstOrThrow({
      where: { targetId: live },
    });
    expect(
      await admin.closeReport(adminId, launchRow.id, "dismissed"),
    ).toMatchObject({ ok: true });
    expect(
      await admin.closeReport(adminId, launchRow.id, "resolved"),
    ).toMatchObject({ ok: false });
  });

  it("counts views and clicks per day for live launches only", async () => {
    const stats = await import("~/server/stats");
    expect(stats.isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(stats.isBot(null)).toBe(true);
    expect(stats.isBot("Mozilla/5.0 (Macintosh) AppleWebKit Safari")).toBe(
      false,
    );
    await stats.recordStat(live, "view");
    await stats.recordStat(live, "view");
    await stats.recordStat(live, "click");
    expect(await stats.recordStat(pending, "view")).toBe(false);
    const summary = await stats.launchStats(live);
    expect(summary).toMatchObject({
      views: 2,
      clicks: 1,
      week: { views: 2, clicks: 1 },
    });
    expect(summary.days).toHaveLength(14);
    expect(summary.days.at(-1)).toMatchObject({ views: 2, clicks: 1 });
    expect((await stats.statTotals([live, other])).get(live)).toEqual({
      views: 2,
      clicks: 1,
    });
  });

  it("shows a public maker profile with live launches only and no email", async () => {
    const { loadMaker } = await import("~/server/makers");
    const profile = await loadMaker(maker);
    expect(profile!.name).toBe("Priya Maker");
    expect(profile!.launches.map((launch) => launch.id).sort()).toEqual(
      [live, other].sort(),
    );
    expect(JSON.stringify(profile)).not.toContain("@example.com");
    expect(await loadMaker(fan)).toBeNull();
    expect(await loadMaker("../etc")).toBeNull();
  });

  it("ranks a finished week for the badge", async () => {
    const { badgeSvg, finalWeekRank } = await import("~/server/badge");
    expect(await finalWeekRank(other)).toBe(1);
    expect(await finalWeekRank(live)).toBe(2);
    const svg = badgeSvg({ score: 1234, rank: 2, theme: "dark" });
    expect(svg).toContain("#2 PRODUCT OF THE WEEK");
    expect(svg).toContain("1,234");
    expect(svg).not.toContain("<script");
  });
});
