import { db } from "~/server/db";
import {
  ensureInbox,
  inboundDomain,
  inboxAddress,
} from "~/server/directory/inbox";
import { completeOrderIfDone } from "~/server/directory/orders";
import type { AgentResult } from "./agent";

const MINUTE = 60 * 1000;
export const MAX_ATTEMPTS = 3;
/** Reasons that are about the site, not this product. */
const SITE_REASONS = new Set([
  "paid_only",
  "badge_required",
  "no_form",
  "offline",
]);
const MANUAL_REASONS = new Set(["human_check", "oauth_only", "phone_required"]);

/**
 * Claims the next runnable task: paid order, an automatic site, and no other
 * task running on the same directory. Directories that need an account wait
 * until the customer connects their email; open forms don't, as long as we
 * have an inbox address to give as the contact.
 */
// Times are stored as UTC without a zone, so the database clock is read as
// UTC too: otherwise a database in another time zone runs retries early.
export async function claimTask() {
  const hasInbox = !!inboundDomain();
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "lms_directory_task" t
    SET "status" = 'running', "claimedAt" = (now() AT TIME ZONE 'utc'), "attempts" = t."attempts" + 1, "updatedAt" = (now() AT TIME ZONE 'utc')
    WHERE t."id" = (
      SELECT t2."id" FROM "lms_directory_task" t2
      JOIN "lms_directory_order" o ON o."id" = t2."orderId" AND o."status" = 'paid'
      JOIN "lms_submission_site" s ON s."domain" = t2."siteDomain" AND s."mode" = 'auto'
      LEFT JOIN "lms_listing_inbox" i ON i."userId" = o."userId"
      WHERE t2."status" = 'queued' AND t2."runAfter" <= (now() AT TIME ZONE 'utc')
        AND (
          i."status" = 'verified'
          OR (${hasInbox} AND s."access" = 'open' AND t2."reason" IS DISTINCT FROM 'email_needed')
        )
        AND NOT EXISTS (
          SELECT 1 FROM "lms_directory_task" r
          WHERE r."siteDomain" = t2."siteDomain" AND r."status" = 'running'
        )
      ORDER BY o."paidAt", t2."createdAt", t2."id"
      FOR UPDATE OF t2 SKIP LOCKED
      LIMIT 1
    )
    RETURNING t."id"`;
  return rows[0]?.id ?? null;
}

export async function loadJob(taskId: string) {
  const task = await db.directoryTask.findUniqueOrThrow({
    where: { id: taskId },
    include: { order: true },
  });
  const site = await db.submissionSite.findUniqueOrThrow({
    where: { domain: task.siteDomain },
  });
  const inbox = await ensureInbox(task.order.userId);
  // Until the customer connects an email, their GetLaunched inbox is the
  // contact address.
  const emailConnected = inbox.status === "verified";
  const email = emailConnected ? inbox.listingEmail : inboxAddress(inbox.token);
  if (!email) throw new Error("No listing email for this order.");
  return { task, order: task.order, site, email, emailConnected };
}

/** Saves what the agent did and moves the task (and order) along. */
export async function recordResult(
  taskId: string,
  attempts: number,
  result: AgentResult,
  now = new Date(),
) {
  const { outcome } = result;
  const task = await db.directoryTask.findUniqueOrThrow({
    where: { id: taskId },
    select: { orderId: true, siteDomain: true },
  });
  let data: Parameters<typeof db.directoryTask.update>[0]["data"];
  let site: "success" | "failure" | null = null;
  if (
    outcome.kind === "submitted" ||
    outcome.kind === "live" ||
    outcome.kind === "already_listed"
  ) {
    const live =
      outcome.kind === "live" ||
      (outcome.kind === "already_listed" && !!outcome.listingUrl);
    data = {
      status: live ? "live" : "submitted",
      reason: null,
      note: outcome.kind === "already_listed" ? "Already listed" : null,
      listingUrl: outcome.listingUrl,
      submittedAt: now,
      liveAt: live ? now : null,
    };
    site = "success";
  } else if (outcome.kind === "give_up" && MANUAL_REASONS.has(outcome.reason)) {
    data = { status: "needs_manual", reason: outcome.reason };
  } else if (
    outcome.kind === "give_up" &&
    (SITE_REASONS.has(outcome.reason) || outcome.reason === "declined")
  ) {
    data = { status: "failed", reason: outcome.reason };
    if (SITE_REASONS.has(outcome.reason)) site = "failure";
  } else if (outcome.kind === "give_up" && outcome.reason === "email_needed") {
    // Waits in the queue until the customer connects their email.
    data = { status: "queued", reason: "email_needed" };
  } else if (outcome.kind === "error" && outcome.service) {
    // Our AI provider was down: try again later without using up an attempt.
    data = {
      status: "queued",
      runAfter: new Date(now.getTime() + 10 * MINUTE),
      attempts: Math.max(0, attempts - 1),
    };
  } else if (attempts < MAX_ATTEMPTS) {
    // Errors, "other" and a verification email that hasn't arrived: retry.
    data = {
      status: "queued",
      runAfter: new Date(now.getTime() + 30 * MINUTE * attempts),
      reason: outcome.kind === "give_up" ? outcome.reason : "error",
    };
  } else {
    data = { status: "needs_manual", reason: "agent_failed" };
  }
  await db.directoryTask.update({
    where: { id: taskId },
    data: {
      ...data,
      claimedAt: null,
      proof: result.proof,
      log: [
        ...result.log,
        outcome.kind === "error"
          ? `error: ${outcome.message}`
          : `note: ${"note" in outcome ? outcome.note : ""}`,
      ].slice(-80),
    },
  });
  if (site === "success")
    await db.submissionSite.update({
      where: { domain: task.siteDomain },
      data: { successes: { increment: 1 } },
    });
  if (site === "failure") {
    const updated = await db.submissionSite.update({
      where: { domain: task.siteDomain },
      data: { failures: { increment: 1 } },
    });
    // Three products in a row couldn't be listed there for site reasons:
    // stop sending new work to it until an admin looks.
    if (updated.failures >= 3 && !updated.successes && !updated.modeOverride)
      await db.submissionSite.update({
        where: { domain: task.siteDomain },
        data: { mode: "off", reason: data.reason as string },
      });
  }
  await completeOrderIfDone(db, task.orderId);
}

/**
 * Housekeeping: tasks whose worker died go back to the queue, and queued
 * tasks follow changes to their site's mode.
 */
export async function sweep(now = new Date()) {
  const staleBefore = new Date(now.getTime() - 20 * MINUTE);
  // A task that keeps killing the worker goes to a person, not round again.
  await db.directoryTask.updateMany({
    where: {
      status: "running",
      claimedAt: { lt: staleBefore },
      attempts: { gte: MAX_ATTEMPTS },
    },
    data: { status: "needs_manual", reason: "agent_failed", claimedAt: null },
  });
  const stale = await db.directoryTask.updateMany({
    where: { status: "running", claimedAt: { lt: staleBefore } },
    data: { status: "queued", claimedAt: null },
  });
  const manual = await db.$executeRaw`
    UPDATE "lms_directory_task" t SET "status" = 'needs_manual', "reason" = COALESCE(s."reason", 'manual'), "updatedAt" = (now() AT TIME ZONE 'utc')
    FROM "lms_submission_site" s
    WHERE s."domain" = t."siteDomain" AND s."mode" = 'manual' AND t."status" = 'queued'`;
  const off = await db.$queryRaw<{ orderId: string }[]>`
    UPDATE "lms_directory_task" t SET "status" = 'skipped', "reason" = COALESCE(s."reason", 'skipped'), "updatedAt" = (now() AT TIME ZONE 'utc')
    FROM "lms_submission_site" s
    WHERE s."domain" = t."siteDomain" AND s."mode" = 'off' AND t."status" IN ('queued', 'needs_manual')
    RETURNING t."orderId"`;
  for (const orderId of new Set(off.map((row) => row.orderId)))
    await completeOrderIfDone(db, orderId);
  return { stale: stale.count, manual, off: off.length };
}

/**
 * Submitted listings with a known URL are checked every 6 hours for 30 days;
 * once the page loads and links the product, the listing is live.
 */
export async function checkLiveListings(
  fetcher: typeof fetch = fetch,
  now = new Date(),
  limit = 20,
) {
  const due = await db.directoryTask.findMany({
    where: {
      status: "submitted",
      listingUrl: { not: null },
      submittedAt: { gte: new Date(now.getTime() - 30 * 24 * 60 * MINUTE) },
      OR: [
        { checkedAt: null },
        { checkedAt: { lt: new Date(now.getTime() - 6 * 60 * MINUTE) } },
      ],
    },
    select: {
      id: true,
      listingUrl: true,
      order: { select: { website: true } },
    },
    take: limit,
  });
  let live = 0;
  for (const task of due) {
    const host = new URL(task.order.website).hostname.replace(/^www\./, "");
    let isLive = false;
    try {
      const response = await fetcher(task.listingUrl!, {
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
        headers: { "User-Agent": "GetLaunched listing check" },
      });
      isLive =
        response.ok && (await response.text()).toLowerCase().includes(host);
    } catch {
      // Try again next time.
    }
    await db.directoryTask.update({
      where: { id: task.id },
      data: isLive
        ? { status: "live", liveAt: now, checkedAt: now }
        : { checkedAt: now },
    });
    if (isLive) live++;
  }
  return { checked: due.length, live };
}
