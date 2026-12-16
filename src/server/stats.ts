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
