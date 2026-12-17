import type { Prisma } from "@prisma/client";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import { db } from "~/server/db";

type Tx = Prisma.TransactionClient;

/** Free launches that go live in one week; the rest move to a later week. */
export const FREE_PER_WEEK = 20;
/** Makers pick this week or any of this many weeks after it. */
export const PICK_WEEKS = 8;
/** How far ahead a free launch is pushed at most when every week is full. */
const MAX_WEEKS_AHEAD = 52;

/** The weeks a maker can pick, as Monday 00:00 UTC timestamps. */
export function pickableWeeks(now = Date.now()) {
  const first = launchWeek(now);
  return Array.from({ length: PICK_WEEKS + 1 }, (_, i) => first + i * WEEK_MS);
}

/** "2026-12-21" for a week's Monday, or null if that isn't a pickable week. */
export function parsePickedWeek(value: string, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const week = Date.parse(value + "T00:00:00Z");
  return pickableWeeks(now).includes(week) ? week : null;
}

/** Free launches already booked into each of these weeks (hidden ones free their spot). */
async function freeCounts(tx: Tx | typeof db, weeks: number[]) {
  if (!weeks.length) return new Map<number, number>();
  const rows = await tx.catalogListing.findMany({
    where: {
      kind: { in: ["product", "upcoming-product"] },
      sample: false,
      featured: false,
      launchedAt: {
        gte: new Date(weeks[0]!),
        lt: new Date(weeks.at(-1)! + WEEK_MS),
      },
    },
    select: { launchedAt: true },
  });
  const counts = new Map<number, number>();
  for (const row of rows) {
    const week = launchWeek(row.launchedAt!);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }
  return counts;
}

/** Each pickable week with how many free spots it has left. */
export async function weekOptions(now = Date.now()) {
  const weeks = pickableWeeks(now);
  const counts = await freeCounts(db, weeks);
  return weeks.map((week) => ({
    week,
    freeLeft: Math.max(0, FREE_PER_WEEK - (counts.get(week) ?? 0)),
  }));
}

/**
 * The week a new launch goes live. Paid launches get the week they picked
 * (this week by default). Free launches get the first week from the one they
 * picked that still has a free spot. Call inside the launch transaction:
 * free bookings are serialized so two can't take the last spot together.
 */
export async function bookWeek(
  tx: Tx,
  {
    free,
    picked,
    now = Date.now(),
  }: {
    free: boolean;
    picked: number | null;
    now?: number;
  },
) {
  const start = picked ?? launchWeek(now);
  if (!free) return start;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('free-launch-weeks'))`;
  const weeks = Array.from(
    { length: MAX_WEEKS_AHEAD },
    (_, i) => start + i * WEEK_MS,
  );
  const counts = await freeCounts(tx, weeks);
  return (
    weeks.find((week) => (counts.get(week) ?? 0) < FREE_PER_WEEK) ??
    weeks.at(-1)!
  );
}

/** When a launch booked for `week` goes live if it is published at `now`. */
export function goLiveAt(week: Date | null, now = Date.now()) {
  return week && week.getTime() > now ? week : new Date(now);
}

let lastPromotion = 0;
/**
 * Moves upcoming launches whose week has started onto the live board. Cheap
 * (one indexed update) and throttled per process, so pages that list
 * launches call it before reading; the daily cron calls it with force.
 */
export async function promoteDueLaunches({
  force = false,
  now = Date.now(),
} = {}) {
  if (!force && now - lastPromotion < 30_000) return 0;
  lastPromotion = now;
  try {
    const { count } = await db.catalogListing.updateMany({
      where: { kind: "upcoming-product", launchedAt: { lte: new Date(now) } },
      data: { kind: "product" },
    });
    return count;
  } catch {
    return 0;
  }
}

/** True while a launch is booked for a week that hasn't started yet. */
export async function isUpcoming(productId: string, tx: Tx | typeof db = db) {
  return !!(await tx.catalogListing.findFirst({
    where: {
      slug: productId,
      kind: "upcoming-product",
      launchedAt: { gt: new Date() },
    },
    select: { slug: true },
  }));
}
