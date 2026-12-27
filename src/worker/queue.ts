import { discardProof, storeProof } from "~/server/storage";
import { db } from "~/server/db";
import {
  ensureInbox,
  inboundDomain,
  inboxAddress,
} from "~/server/directory/inbox";
import { completeOrderIfDone, replaceTask } from "~/server/directory/orders";
import type { AgentResult } from "./agent";

const MINUTE = 60 * 1000;
/**
 * Runs per directory before it's swapped. A second run often works (44 of 79
 * did); a third rarely does (21 of 113) and costs as much as trying a fresh
 * directory, which works about half the time.
 */
export const MAX_ATTEMPTS = 2;
/** An assist run that stopped reporting for this long went away. */
const ASSIST_STALE = 60 * MINUTE;
/** The reason a running task carries while the assist worker has it. */
export const ASSIST = "assist";
/**
 * Reasons the directory won't list this product now: it's swapped for the
 * next directory in the order and moves toward the back of the list.
 */
const SWAP_REASONS = new Set([
  "paid_only",
  "badge_required",
  "no_form",
  "offline",
  "declined",
  "oauth_only",
  "phone_required",
]);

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
      -- Paying customers first; free gift orders use the time left over.
      ORDER BY (o."priceCents" = 0), o."paidAt", t2."createdAt", t2."id"
      FOR UPDATE OF t2 SKIP LOCKED
      LIMIT 1
    )
    RETURNING t."id"`;
  return rows[0]?.id ?? null;
}

/**
 * Claims the next directory waiting for a person to pass its human check,
 * for the assist worker: paid order, an automatic site, still inside its
 * window, and no other task running on the same directory. Its attempts are
 * left alone: a person is at the keyboard.
 */
export async function claimAssistTask(
  orderId: string | null = null,
  skip: string[] = [],
) {
  const hasInbox = !!inboundDomain();
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "lms_directory_task" t
    SET "status" = 'running', "reason" = ${ASSIST}, "claimedAt" = (now() AT TIME ZONE 'utc'), "updatedAt" = (now() AT TIME ZONE 'utc')
    WHERE t."id" = (
      SELECT t2."id" FROM "lms_directory_task" t2
      JOIN "lms_directory_order" o ON o."id" = t2."orderId" AND o."status" = 'paid'
      JOIN "lms_submission_site" s ON s."domain" = t2."siteDomain" AND s."mode" = 'auto'
      LEFT JOIN "lms_listing_inbox" i ON i."userId" = o."userId"
      WHERE t2."status" = 'needs_manual' AND t2."reason" = 'human_check'
        AND (${orderId}::text IS NULL OR t2."orderId" = ${orderId})
        AND NOT (t2."id" = ANY(${skip}::text[]))
        AND (
          i."status" = 'verified'
          OR (${hasInbox} AND s."access" = 'open')
        )
        AND NOT EXISTS (
          SELECT 1 FROM "lms_directory_task" r
          WHERE r."siteDomain" = t2."siteDomain" AND r."status" = 'running'
        )
      ORDER BY o."paidAt", t2."updatedAt", t2."id"
      FOR UPDATE OF t2 SKIP LOCKED
      LIMIT 1
    )
    RETURNING t."id"`;
  return rows[0]?.id ?? null;
}

/**
 * Claims a directory an admin asked to solve from the admin page (remote
 * assist), oldest request first, and marks the session as under way.
 */
export async function claimRemoteAssist() {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "lms_directory_task" t
    SET "status" = 'running', "reason" = ${ASSIST}, "claimedAt" = (now() AT TIME ZONE 'utc'), "updatedAt" = (now() AT TIME ZONE 'utc')
    WHERE t."id" = (
      SELECT t2."id" FROM "lms_directory_task" t2
      JOIN "lms_assist_session" a ON a."taskId" = t2."id" AND a."state" = 'requested'
      JOIN "lms_directory_order" o ON o."id" = t2."orderId" AND o."status" = 'paid'
      JOIN "lms_submission_site" s ON s."domain" = t2."siteDomain" AND s."mode" = 'auto'
      WHERE t2."status" = 'needs_manual' AND t2."reason" = 'human_check'
        AND NOT EXISTS (
          SELECT 1 FROM "lms_directory_task" r
          WHERE r."siteDomain" = t2."siteDomain" AND r."status" = 'running'
        )
      ORDER BY a."createdAt", t2."id"
      FOR UPDATE OF t2 SKIP LOCKED
      LIMIT 1
    )
    RETURNING t."id"`;
  const id = rows[0]?.id ?? null;
  if (id)
    await db.assistSession.update({
      where: { taskId: id },
      data: { state: "working" },
    });
  return id;
}

/**
 * Ends remote assist sessions nobody will finish: requests the admin left
 * (or that can't run any more), and sessions whose worker went away.
 */
export async function expireAssistSessions(now = new Date()) {
  const left = await db.assistSession.updateMany({
    where: {
      state: "requested",
      OR: [
        { viewerAt: { lt: new Date(now.getTime() - 2 * MINUTE) } },
        { task: { NOT: { status: "needs_manual", reason: "human_check" } } },
      ],
    },
    data: { state: "finished", result: "abandoned" },
  });
  const lost = await db.assistSession.updateMany({
    where: {
      state: { in: ["working", "waiting"] },
      task: { NOT: { status: "running", reason: ASSIST } },
    },
    data: { state: "finished", result: "interrupted" },
  });
  return left.count + lost.count;
}

/** How many directories wait for a person, for the assist worker's summary. */
export async function assistBacklog(orderId: string | null = null) {
  return db.directoryTask.count({
    where: {
      status: "needs_manual",
      reason: "human_check",
      order: { status: "paid" },
      ...(orderId ? { orderId } : {}),
    },
  });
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

/**
 * Saves what the agent did and moves the task (and order) along. `assist`:
 * the run came from the assist worker, where a person passes human checks.
 */
export async function recordResult(
  taskId: string,
  attempts: number,
  result: AgentResult,
  now = new Date(),
  { assist = false } = {},
) {
  const { outcome } = result;
  const task = await db.directoryTask.findUniqueOrThrow({
    where: { id: taskId },
    select: {
      orderId: true,
      siteDomain: true,
      proof: true,
      order: { select: { priceCents: true } },
    },
  });
  // The screenshot goes to R2; the row keeps a reference (or, without R2,
  // the image itself).
  const proof = await storeProof(task.orderId, taskId, result.proof);
  const waitForPerson = {
    status: "needs_manual",
    reason: "human_check",
  } as const;
  let data: Parameters<typeof db.directoryTask.update>[0]["data"];
  let worked = false;
  let replace: string | null = null;
  // Whether a swap counts against the directory (moves it down the list).
  let siteFailed = true;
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
    worked = true;
  } else if (outcome.kind === "give_up" && outcome.reason === "human_check") {
    // A CAPTCHA: swapped for the next directory like any failure (nothing
    // waits for a person; with no directory left it couldn't list). A run
    // an admin started by hand (skipped, or still blocked) goes back to them.
    data = waitForPerson;
    if (!assist) replace = "human_check";
  } else if (outcome.kind === "give_up" && SWAP_REASONS.has(outcome.reason)) {
    data = { status: "failed", reason: outcome.reason };
    replace = outcome.reason;
  } else if (
    outcome.kind === "give_up" &&
    outcome.reason === "email_needed" &&
    task.order.priceCents === 0
  ) {
    // A free order never asks for an email: swap it for another open form.
    // The directory itself is fine for paid orders, so it isn't counted.
    data = { status: "failed", reason: "email_needed" };
    replace = "email_needed";
    siteFailed = false;
  } else if (outcome.kind === "give_up" && outcome.reason === "email_needed") {
    // Waits in the queue until the customer connects their email.
    data = { status: "queued", reason: "email_needed" };
  } else if (assist) {
    // Anything else in an assist run (an error, an email that didn't come):
    // back to the people's list, not to the server worker, which can't get
    // past the check.
    data = waitForPerson;
  } else if (outcome.kind === "error" && outcome.service) {
    // Our AI provider was down: try again later without using up an attempt.
    data = {
      status: "queued",
      runAfter: new Date(now.getTime() + 10 * MINUTE),
      attempts: Math.max(0, attempts - 1),
    };
  } else if (attempts < (await attemptLimit(task.siteDomain))) {
    // Errors, "other" and a verification email that hasn't arrived: retry.
    data = {
      status: "queued",
      runAfter: new Date(now.getTime() + 30 * MINUTE * attempts),
      reason: outcome.kind === "give_up" ? outcome.reason : "error",
    };
  } else {
    data = { status: "failed", reason: "agent_failed" };
    replace = "agent_failed";
  }
  await db.directoryTask.update({
    where: { id: taskId },
    data: {
      ...data,
      claimedAt: null,
      proof,
      log: [
        ...result.log,
        outcome.kind === "error"
          ? `error: ${outcome.message}`
          : `note: ${"note" in outcome ? outcome.note : ""}`,
      ].slice(-80),
    },
  });
  if (task.proof !== proof) await discardProof(task.proof);
  if (worked)
    await db.submissionSite.update({
      where: { domain: task.siteDomain },
      data: { successes: { increment: 1 } },
    });
  if (replace)
    await replaceDirectory(taskId, task.siteDomain, replace, siteFailed);
  await completeOrderIfDone(db, task.orderId);
}

/**
 * A directory that has never worked for any order and has failed twice
 * gets one run: retrying it is the likeliest money wasted.
 */
async function attemptLimit(domain: string) {
  const site = await db.submissionSite.findUnique({
    where: { domain },
    select: { successes: true, failures: true },
  });
  return site && site.successes === 0 && site.failures >= 2 ? 1 : MAX_ATTEMPTS;
}

/**
 * Swaps a directory the agent couldn't list for the next one in the order,
 * and counts the failure so the directory moves toward the back of the list.
 */
async function replaceDirectory(
  taskId: string,
  domain: string,
  reason: string,
  failed = true,
) {
  if (failed)
    await db.submissionSite.updateMany({
      where: { domain },
      data: { failures: { increment: 1 } },
    });
  await replaceTask(taskId, reason);
}

/**
 * Housekeeping: tasks whose worker died go back to the queue, and queued
 * tasks follow changes to their site's mode.
 */
export async function sweep(now = new Date()) {
  const staleBefore = new Date(now.getTime() - 20 * MINUTE);
  // Runs of the server worker; assist runs are handled below. (A plain
  // `not: ASSIST` would also skip tasks without a reason.)
  const serverRun = {
    OR: [{ reason: null }, { reason: { not: ASSIST } }],
  };
  // A task that keeps killing the worker is swapped for another directory.
  for (const task of await db.directoryTask.findMany({
    where: {
      status: "running",
      claimedAt: { lt: staleBefore },
      attempts: { gte: MAX_ATTEMPTS },
      ...serverRun,
    },
    select: { id: true, siteDomain: true },
  }))
    await replaceDirectory(task.id, task.siteDomain, "agent_failed");
  const stale = await db.directoryTask.updateMany({
    where: { status: "running", claimedAt: { lt: staleBefore }, ...serverRun },
    data: { status: "queued", claimedAt: null },
  });
  // An assist run whose computer went away goes back on the people's list.
  const staleAssist = await db.directoryTask.updateMany({
    where: {
      status: "running",
      reason: ASSIST,
      claimedAt: { lt: new Date(now.getTime() - ASSIST_STALE) },
    },
    data: { status: "needs_manual", reason: "human_check", claimedAt: null },
  });
  // Only CAPTCHAs wait for a person (they stay until one clears them, or the
  // order is complete). Other directories that would
  // (older tasks, or a site an admin moved to manual or off) are swapped.
  const swap = await db.$queryRaw<
    {
      id: string;
      siteDomain: string;
      orderId: string;
      reason: string;
      manual: boolean;
    }[]
  >`
    SELECT t."id", t."siteDomain", t."orderId",
      (t."status" = 'needs_manual' AND s."mode" = 'auto') AS "manual",
      COALESCE(CASE WHEN t."status" = 'needs_manual' THEN t."reason" END, s."reason", 'manual') AS "reason"
    FROM "lms_directory_task" t
    JOIN "lms_submission_site" s ON s."domain" = t."siteDomain"
    WHERE (t."status" = 'needs_manual' AND t."reason" IS DISTINCT FROM 'human_check')
      OR (t."status" IN ('queued', 'needs_manual') AND s."mode" <> 'auto')`;
  for (const task of swap)
    // An admin switching a site off isn't the site failing.
    await replaceDirectory(task.id, task.siteDomain, task.reason, task.manual);
  for (const orderId of new Set(swap.map((row) => row.orderId)))
    await completeOrderIfDone(db, orderId);
  return {
    stale: stale.count,
    staleAssist: staleAssist.count,
    replaced: swap.length,
  };
}

const LIVE_CHECK_EVERY = 6 * 60 * MINUTE;
/**
 * Checks happen in shared rounds (00:00, 06:00, 12:00 and 18:00 UTC), not
 * 6 hours after each listing's own last check: that gave every listing its
 * own time, and the worker woke the database for each of them.
 */
const roundStart = (now: Date) =>
  Math.floor(now.getTime() / LIVE_CHECK_EVERY) * LIVE_CHECK_EVERY;
const LIVE_CHECK_FOR = 30 * 24 * 60 * MINUTE;

/** Submitted listings whose live check is due (or will be, after `now`). */
const checkable = (now: Date) => ({
  status: "submitted",
  listingUrl: { not: null },
  submittedAt: { gte: new Date(now.getTime() - LIVE_CHECK_FOR) },
});

/**
 * Submitted listings with a known URL are checked every 6 hours for 30 days;
 * once the page loads and links the product, the listing is live. Everything
 * due is checked in one go, a few at a time, so the worker (and the
 * database) can sleep until the next round.
 */
export async function checkLiveListings(
  fetcher: typeof fetch = fetch,
  now = new Date(),
  limit = 500,
  parallel = 8,
) {
  const due = await db.directoryTask.findMany({
    where: {
      ...checkable(now),
      OR: [
        { checkedAt: null },
        { checkedAt: { lt: new Date(roundStart(now)) } },
      ],
    },
    select: {
      id: true,
      listingUrl: true,
      order: { select: { website: true } },
    },
    orderBy: { checkedAt: { sort: "asc", nulls: "first" } },
    take: limit,
  });
  let live = 0;
  const queue = [...due];
  const next = async (): Promise<void> => {
    const task = queue.shift();
    if (!task) return;
    if (await checkOne(task)) live++;
    return next();
  };
  await Promise.all(Array.from({ length: parallel }, next));
  return { checked: due.length, live };

  async function checkOne(task: (typeof due)[number]) {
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
    return isLive;
  }
}

/**
 * When the worker next has something to do without being woken: the
 * earliest retry still in the future, or the next listing check. Work that
 * is due already but can't run (waiting for a customer's email, say) starts
 * when the web app wakes the worker, so it isn't counted. Null: nothing.
 */
export async function nextDueAt(now = new Date()) {
  const [retry, check] = await Promise.all([
    db.directoryTask.findFirst({
      where: {
        status: "queued",
        runAfter: { gt: now },
        order: { status: "paid" },
      },
      orderBy: { runAfter: "asc" },
      select: { runAfter: true },
    }),
    db.directoryTask.findFirst({
      where: { ...checkable(now), checkedAt: { not: null } },
      select: { id: true },
    }),
  ]);
  const times = [
    retry?.runAfter.getTime(),
    check && roundStart(now) + LIVE_CHECK_EVERY,
  ].filter((time): time is number => typeof time === "number");
  return times.length ? Math.min(...times) : null;
}
