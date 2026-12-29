import { timingSafeEqual } from "node:crypto";
import { env } from "~/env";
import { deleteOldInboundEmail } from "~/server/directory/inbox";
import { deleteOldRateLimits } from "~/server/rate-limit";
import { promoteDueLaunches } from "~/server/schedule";
import { refreshCatalog } from "~/server/catalog-refresh";
import { recheckBadges } from "~/server/badge-check";
import {
  queueDirectoryOffers,
  queueExistingMakerOffers,
} from "~/server/directory-offers";
import {
  deliverPendingEmails,
  queueMakerReports,
  queueWeeklyDigest,
} from "~/server/email-notifications";

export const maxDuration = 60;
/** Stop starting new batches after this, so the function ends in time. */
const BUDGET_MS = 45_000;

function authorized(request: Request) {
  if (!env.CRON_SECRET) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily job (see vercel.json). On Monday it queues the weekly winners email
 * and each maker's weekly report;
 * every day it queues the directory emails that are due (new and existing makers), sends whatever is waiting in the email outbox and deletes
 * forwarded directory mail older than 14 days. Any scheduler
 * can call it with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  if (!env.CRON_SECRET)
    return Response.json({ error: "Set CRON_SECRET first." }, { status: 503 });
  if (!authorized(request))
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  const started = Date.now();
  const promoted = await promoteDueLaunches({ force: true });
  if (promoted) refreshCatalog();
  const badges = await recheckBadges().catch(() => null);
  const digest = await queueWeeklyDigest();
  const reports = await queueMakerReports();
  // A day after a launch goes live or a free order finishes.
  const offers = await queueDirectoryOffers();
  // Once to everyone who launched before, a batch a day.
  const existingOffers = await queueExistingMakerOffers();
  // Forwarded directory mail is kept for 14 days only.
  const inboundDeleted = await deleteOldInboundEmail();
  await deleteOldRateLimits();
  let delivered = 0;
  while (Date.now() - started < BUDGET_MS) {
    const results = await deliverPendingEmails(50);
    delivered += results.length;
    if (!results.length) break;
  }
  return Response.json({
    promoted,
    badges,
    digest,
    reports,
    offers,
    existingOffers,
    delivered,
    inboundDeleted,
  });
}
