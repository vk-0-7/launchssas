import { Prisma } from "@prisma/client";
import sharp, { type Sharp } from "sharp";
import type { z } from "zod";
import type { adEditInput } from "~/lib/ads";
import { db } from "~/server/db";
import { refreshActiveAds } from "./ads-cache";
import type { StatEvent } from "~/server/stats";

const DAY = 24 * 60 * 60 * 1000;
/** Statuses whose ad is on the site while it's paid for. */
export const RUNNING_AD_STATUSES = ["active", "past_due"];

/** Adds one view or click to today's (UTC) row of an ad that is running. */
export async function recordAdStat(adId: string, event: StatEvent) {
  const column = Prisma.raw(event === "view" ? '"views"' : '"clicks"');
  const count = await db.$executeRaw`
    INSERT INTO "lms_ad_stat" ("adId", "day", ${column})
    SELECT "id", (now() AT TIME ZONE 'utc')::date, 1
    FROM "lms_ad_booking"
    WHERE "id" = ${adId}
      AND "status" IN (${Prisma.join(RUNNING_AD_STATUSES)})
      AND "paidUntil" > now()
    ON CONFLICT ("adId", "day")
    DO UPDATE SET ${column} = "lms_ad_stat".${column} + 1`;
  return count > 0;
}

type Totals = { views: number; clicks: number };
export type AdStats = Totals & {
  week: Totals;
  /** Since the current paid week started; null when the ad isn't paid now. */
  paidWeek: Totals | null;
  /** The last 14 days, oldest first, including days with nothing. */
  days: ({ day: string } & Totals)[];
};

const add = (sum: Totals, row: Totals) => ({
  views: sum.views + row.views,
  clicks: sum.clicks + row.clicks,
});
const zero = (): Totals => ({ views: 0, clicks: 0 });

/** Views and clicks for each of several ads, keyed by ad id. */
export async function adStats(
  ads: { id: string; paidUntil: Date | null }[],
  now = new Date(),
) {
  const result = new Map<string, AdStats>();
  if (!ads.length) return result;
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - 13 * DAY);
  const ids = ads.map((ad) => ad.id);
  const [totals, rows] = await Promise.all([
    db.adStat.groupBy({
      by: ["adId"],
      where: { adId: { in: ids } },
      _sum: { views: true, clicks: true },
    }),
    // Back far enough for both the chart and the current paid week.
    db.adStat.findMany({
      where: { adId: { in: ids }, day: { gte: since } },
      select: { adId: true, day: true, views: true, clicks: true },
    }),
  ]);
  for (const ad of ads) {
    const total = totals.find((row) => row.adId === ad.id)?._sum;
    const own = rows.filter((row) => row.adId === ad.id);
    const byDay = new Map(
      own.map((row) => [row.day.toISOString().slice(0, 10), row]),
    );
    const days = Array.from({ length: 14 }, (_, index) => {
      const day = new Date(since.getTime() + index * DAY)
        .toISOString()
        .slice(0, 10);
      const row = byDay.get(day);
      return { day, views: row?.views ?? 0, clicks: row?.clicks ?? 0 };
    });
    let paidWeek: Totals | null = null;
    if (ad.paidUntil && ad.paidUntil > now) {
      // Stats are daily, so the paid week counts from the day it started.
      const start = new Date(ad.paidUntil.getTime() - 7 * DAY);
      start.setUTCHours(0, 0, 0, 0);
      paidWeek = own
        .filter((row) => row.day >= start)
        .reduce<Totals>(add, zero());
    }
    result.set(ad.id, {
      views: total?.views ?? 0,
      clicks: total?.clicks ?? 0,
      week: days.slice(-7).reduce<Totals>(add, zero()),
      paidWeek,
      days,
    });
  }
  return result;
}

async function webp(dataUrl: string, resize: (image: Sharp) => Sharp) {
  const input = Buffer.from(dataUrl.split(",")[1]!, "base64");
  const output = await resize(sharp(input, { limitInputPixels: 1600 * 1600 }))
    .webp()
    .toBuffer();
  return "data:image/webp;base64," + output.toString("base64");
}

/** Resizes an ad's uploads; throws a message for the advertiser on bad input. */
export async function adImages(input: {
  logo?: string;
  previewImage?: string;
}) {
  let logo: string | null = null;
  let previewImage: string | null = null;
  if (input.logo)
    try {
      logo = await webp(input.logo, (image) =>
        image.resize(256, 256, { fit: "contain" }),
      );
    } catch {
      throw new AdImageError("Upload a valid product logo.");
    }
  if (input.previewImage)
    try {
      previewImage = await webp(input.previewImage, (image) =>
        image.resize(1400, 1000, { fit: "inside", withoutEnlargement: true }),
      );
    } catch {
      throw new AdImageError("Upload a valid preview image.");
    }
  return { logo, previewImage };
}
export class AdImageError extends Error {}

export type AdEdit = z.infer<typeof adEditInput>;
export type UpdateAdResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/**
 * Changes an ad's words, link, images or sidebar. The subscription and paid
 * period are untouched, so editing never charges again.
 */
export async function updateAd(
  userId: string,
  id: string,
  input: AdEdit,
): Promise<UpdateAdResult> {
  const ad = await db.adBooking.findUnique({
    where: { id },
    select: { userId: true, status: true },
  });
  if (ad?.userId !== userId)
    return { ok: false, status: 404, error: "Ad not found." };
  if (ad.status === "checkout_failed")
    return {
      ok: false,
      status: 409,
      error: "This ad was never paid for. Create a new ad instead.",
    };
  let images: Awaited<ReturnType<typeof adImages>>;
  try {
    images = await adImages(input);
  } catch (error) {
    if (error instanceof AdImageError)
      return { ok: false, status: 400, error: error.message };
    throw error;
  }
  await db.adBooking.update({
    where: { id },
    data: {
      website: input.website,
      name: input.name,
      tagline: input.tagline,
      description: input.description,
      slot: input.slot,
      ...images,
      editedAt: new Date(),
    },
  });
  refreshActiveAds();
  return { ok: true };
}

export const AD_FILTERS = ["running", "all"] as const;
export type AdFilter = (typeof AD_FILTERS)[number];

/** Ads for the admin, newest first, with their numbers. */
export async function listAds(filter: AdFilter, page: number, pageSize = 25) {
  const where: Prisma.AdBookingWhereInput =
    filter === "running"
      ? { status: { in: RUNNING_AD_STATUSES }, paidUntil: { gt: new Date() } }
      : { status: { not: "checkout_failed" } };
  const [rows, total] = await Promise.all([
    db.adBooking.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        website: true,
        slot: true,
        status: true,
        paidUntil: true,
        editedAt: true,
        createdAt: true,
        userId: true,
      },
    }),
    db.adBooking.count({ where }),
  ]);
  const [stats, users] = await Promise.all([
    adStats(rows),
    db.user.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
      select: { id: true, email: true },
    }),
  ]);
  return {
    total,
    rows: rows.map((row) => ({
      ...row,
      email: users.find((user) => user.id === row.userId)?.email ?? "",
      stats: stats.get(row.id)!,
    })),
  };
}
