import { Prisma } from "@prisma/client";
import { db } from "~/server/db";

export type StatEvent = "view" | "click";
const DAY = 24 * 60 * 60 * 1000;

/** Crawlers, link previews and headless browsers don't count. */
export function isBot(userAgent: string | null) {
  return (
    !userAgent ||
    /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|python|curl|wget|httpclient/i.test(
      userAgent,
    )
  );
}

/** Adds one view or website click to today's (UTC) row of a live launch. */
export async function recordStat(productId: string, event: StatEvent) {
  const column = Prisma.raw(event === "view" ? '"views"' : '"clicks"');
  const count = await db.$executeRaw`
    INSERT INTO "lms_product_stat" ("productId", "day", ${column})
    SELECT "id", (now() AT TIME ZONE 'utc')::date, 1
    FROM "lms_product_launch" WHERE "id" = ${productId} AND "published"
    ON CONFLICT ("productId", "day")
    DO UPDATE SET ${column} = "lms_product_stat".${column} + 1`;
  return count > 0;
}

export type LaunchStats = {
  views: number;
  clicks: number;
  week: { views: number; clicks: number };
  /** The last 14 days, oldest first, including days with nothing. */
  days: { day: string; views: number; clicks: number }[];
};

export async function launchStats(productId: string): Promise<LaunchStats> {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - 13 * DAY);
  const [total, recent] = await Promise.all([
    db.productStat.aggregate({
      where: { productId },
      _sum: { views: true, clicks: true },
    }),
    db.productStat.findMany({
      where: { productId, day: { gte: since } },
      select: { day: true, views: true, clicks: true },
    }),
  ]);
  const byDay = new Map(
    recent.map((row) => [row.day.toISOString().slice(0, 10), row]),
  );
  const days = Array.from({ length: 14 }, (_, index) => {
    const day = new Date(since.getTime() + index * DAY)
      .toISOString()
      .slice(0, 10);
    const row = byDay.get(day);
    return { day, views: row?.views ?? 0, clicks: row?.clicks ?? 0 };
  });
  const week = days.slice(-7).reduce(
    (sum, row) => ({
      views: sum.views + row.views,
      clicks: sum.clicks + row.clicks,
    }),
    { views: 0, clicks: 0 },
  );
  return {
    views: total._sum.views ?? 0,
    clicks: total._sum.clicks ?? 0,
    week,
    days,
  };
}

export const ANALYTICS_RANGES = [7, 30, 90] as const;

/** Views, clicks and upvotes across all of a maker's live launches. */
export async function makerAnalytics(userId: string, range: number) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - (range - 1) * DAY);
  const launches = await db.productLaunch.findMany({
    where: { userId, published: true },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, logo: true },
  });
  const ids = launches.map((launch) => launch.id);
  const [rows, votes] = await Promise.all([
    db.productStat.findMany({
      where: { productId: { in: ids }, day: { gte: since } },
      select: { productId: true, day: true, views: true, clicks: true },
    }),
    db.productVote.groupBy({
      by: ["productId"],
      where: { productId: { in: ids }, createdAt: { gte: since } },
      _count: { _all: true },
    }),
  ]);
  const days = Array.from({ length: range }, (_, index) => ({
    day: new Date(since.getTime() + index * DAY).toISOString().slice(0, 10),
    views: 0,
    clicks: 0,
  }));
  const byDay = new Map(days.map((day) => [day.day, day]));
  const products = launches.map((launch) => ({
    ...launch,
    views: 0,
    clicks: 0,
    upvotes: votes.find((v) => v.productId === launch.id)?._count._all ?? 0,
  }));
  const byId = new Map(products.map((product) => [product.id, product]));
  for (const row of rows)
    for (const sum of [
      byDay.get(row.day.toISOString().slice(0, 10)),
      byId.get(row.productId),
    ])
      if (sum) {
        sum.views += row.views;
        sum.clicks += row.clicks;
      }
  products.sort((a, b) => b.views - a.views);
  const total = (key: "views" | "clicks" | "upvotes") =>
    products.reduce((sum, product) => sum + product[key], 0);
  return {
    days,
    products,
    views: total("views"),
    clicks: total("clicks"),
    upvotes: total("upvotes"),
  };
}

/** All-time views and clicks for several launches (for the dashboard). */
export async function statTotals(productIds: string[]) {
  if (!productIds.length)
    return new Map<string, { views: number; clicks: number }>();
  const rows = await db.productStat.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds } },
    _sum: { views: true, clicks: true },
  });
  return new Map(
    rows.map((row) => [
      row.productId,
      { views: row._sum.views ?? 0, clicks: row._sum.clicks ?? 0 },
    ]),
  );
}
