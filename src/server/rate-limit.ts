import { db } from "~/server/db";

/**
 * Counts one use of `key` and says whether it is within `max` uses per
 * window. Stored in PostgreSQL, so the limit holds across serverless
 * instances. Fixed windows: the count resets `windowMs` after the window's
 * first use.
 */
export async function allow(key: string, max: number, windowMs: number) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "lms_rate_limit" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "lms_rate_limit"."windowStart" < now() - make_interval(secs => ${windowMs / 1000})
        THEN 1 ELSE "lms_rate_limit"."count" + 1 END,
      "windowStart" = CASE
        WHEN "lms_rate_limit"."windowStart" < now() - make_interval(secs => ${windowMs / 1000})
        THEN now() ELSE "lms_rate_limit"."windowStart" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 1) <= max;
}

/** Drops counters whose window ended more than a day ago (daily cron). */
export async function deleteOldRateLimits(now = new Date()) {
  const { count } = await db.rateLimit.deleteMany({
    where: { windowStart: { lt: new Date(now.getTime() - 2 * 86_400_000) } },
  });
  return count;
}
