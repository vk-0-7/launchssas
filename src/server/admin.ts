import type { Prisma } from "@prisma/client";
import { env } from "~/env";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import { db } from "~/server/db";
import { dodo } from "~/server/dodo";
import type {
  DirectoryRequestPayload,
  LaunchStatusPayload,
} from "~/server/email-notifications";
import { cancelBundledOrder } from "~/server/directory/orders";
import {
  BUNDLE_LAUNCH_CENTS,
  orderProgress,
  partialRefund,
} from "~/server/refunds";
import { deleteComment } from "~/server/engagement";
import { isUniqueViolation, lockWebsite } from "~/server/publish";
import { refreshCatalog } from "~/server/catalog-refresh";

type Tx = Prisma.TransactionClient;
export const PAGE_SIZE = 25;
const DAY = 24 * 60 * 60 * 1000;

export const DIRECTORY_STATUSES = [
  "new",
  "in_progress",
  "done",
  "rejected",
] as const;
export type DirectoryStatus = (typeof DIRECTORY_STATUSES)[number];

/** Launch issues set by admins (others come from checkout and payments). */
const REMOVED = "removed_by_admin";
const REFUNDING = "refunding";
const REFUNDED = "refunded";

/** Lowercased emails from ADMIN_EMAILS. */
export function adminEmails() {
  return new Set(
    (env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Admins are signed-in users whose verified email is in ADMIN_EMAILS. */
export function isAdmin(
  user: { email: string; emailVerified: boolean } | null | undefined,
) {
  return (
    !!user?.emailVerified && adminEmails().has(user.email.trim().toLowerCase())
  );
}

/** Queues a service email to the maker about their launch. */
async function notifyMaker(
  tx: Tx | typeof db,
  launchId: string,
  payload: LaunchStatusPayload,
  dedupeKey?: string,
) {
  const launch = await tx.productLaunch.findUnique({
    where: { id: launchId },
    select: { userId: true },
  });
  if (!launch) return;
  await tx.emailNotification.createMany({
    data: [
      {
        userId: launch.userId,
        productId: launchId,
        kind: "launch_status",
        dedupeKey,
        payload: { ...payload, note: payload.note ?? "" },
      },
    ],
    skipDuplicates: true,
  });
}

/** Marks open reports about something the admins dealt with as resolved. */
function closeReports(
  tx: Tx | typeof db,
  targetType: "launch" | "comment",
  targetId: string,
) {
  return tx.productReport.updateMany({
    where: { targetType, targetId, status: "open" },
    data: { status: "resolved", resolvedAt: new Date() },
  });
}

export function log(
  tx: Tx | typeof db,
  adminId: string,
  action: string,
  targetId: string,
  note?: string | null,
) {
  return tx.adminAction.create({
    data: { adminId, action, targetId, note: note?.slice(0, 1000) ?? null },
  });
}

export type ActionResult = { ok: boolean; message: string };
const ok = (message: string): ActionResult => ({ ok: true, message });
const fail = (message: string): ActionResult => ({ ok: false, message });

/**
 * Takes a live launch off the site. Votes, comments and its ranking data are
 * kept (the catalog row is set aside, not deleted) so it can be restored.
 */
export async function hideLaunch(adminId: string, id: string, note: string) {
  return db.$transaction(async (tx) => {
    const { count } = await tx.productLaunch.updateMany({
      where: { id, published: true },
      data: { published: false, issue: REMOVED },
    });
    if (!count) return fail("That launch isn’t live.");
    await tx.catalogListing.updateMany({
      where: { slug: id, kind: { in: ["product", "upcoming-product"] } },
      data: { kind: "hidden-product" },
    });
    refreshCatalog();
    await log(tx, adminId, "launch.hide", id, note);
    await closeReports(tx, "launch", id);
    await notifyMaker(tx, id, { event: "hidden", note });
    return ok("Launch hidden from the site. The maker was emailed.");
  });
}

/** Puts a hidden launch back, unless its website went live elsewhere since. */
export async function restoreLaunch(adminId: string, id: string) {
  try {
    return await db.$transaction(async (tx) => {
      const launch = await tx.productLaunch.findFirst({
        where: { id, issue: REMOVED },
        select: { siteKey: true },
      });
      if (!launch)
        return fail("Only launches hidden by an admin can be restored.");
      await lockWebsite(tx, launch.siteKey);
      const other = await tx.productLaunch.findFirst({
        where: {
          siteKey: launch.siteKey,
          published: true,
          supersededAt: null,
          id: { not: id },
        },
        select: { id: true },
      });
      if (other)
        return fail(
          "Another launch of this website is live, so this one can’t be restored.",
        );
      await tx.productLaunch.update({
        where: { id },
        data: { published: true, issue: null },
      });
      const listing = await tx.catalogListing.findUnique({
        where: { slug: id },
        select: { launchedAt: true },
      });
      await tx.catalogListing.updateMany({
        where: { slug: id, kind: "hidden-product" },
        data: {
          // Back to the upcoming list if its week hasn't started yet.
          kind:
            listing?.launchedAt && listing.launchedAt.getTime() > Date.now()
              ? "upcoming-product"
              : "product",
        },
      });
      refreshCatalog();
      await log(tx, adminId, "launch.restore", id);
      await notifyMaker(tx, id, { event: "restored" });
      return ok("Launch restored. The maker was emailed.");
    });
  } catch (error) {
    if (isUniqueViolation(error))
      return fail(
        "Another launch of this website is live, so this one can’t be restored.",
      );
    throw error;
  }
}

/**
 * Refunds a launch's payment through Dodo. Only for launches that aren't
 * listed; hide one first. For Premium + directories, the directory part
 * follows its own rule: once submissions have started (or part of it was
 * already refunded) only the launch's share is returned and the order keeps
 * going. The row is claimed before calling Dodo so a double click can't
 * refund twice.
 */
export async function refundLaunch(adminId: string, id: string, note: string) {
  const launch = await db.productLaunch.findUnique({
    where: { id },
    select: {
      published: true,
      paymentId: true,
      refundId: true,
      issue: true,
      checkoutId: true,
    },
  });
  if (!launch) return fail("Launch not found.");
  if (launch.published) return fail("Hide the launch before refunding it.");
  if (launch.refundId) return fail("This launch was already refunded.");
  if (!launch.paymentId)
    return fail(
      "No Dodo payment is saved for this launch. Refund it in the Dodo dashboard, then mark it refunded.",
    );
  if (launch.issue === REFUNDING)
    return fail("A refund is already in progress.");
  const { count } = await db.productLaunch.updateMany({
    where: { id, refundId: null, published: false, issue: launch.issue },
    data: { issue: REFUNDING },
  });
  if (!count)
    return fail("The launch changed meanwhile. Reload and try again.");
  try {
    const reason = note || "Launch could not be listed on GetLaunched.";
    const keepOrder = await bundledOrderContinues(launch.checkoutId);
    const refund = keepOrder
      ? await partialRefund(launch.paymentId, BUNDLE_LAUNCH_CENTS, reason)
      : await dodo().refunds.create({ payment_id: launch.paymentId, reason });
    await db.productLaunch.update({
      where: { id },
      data: { issue: REFUNDED, refundId: refund.refund_id },
    });
    if (!keepOrder) await stopBundledOrder(launch.checkoutId);
    await log(
      db,
      adminId,
      "launch.refund",
      id,
      `${refund.refund_id} (${refund.status}) ${note}`.trim(),
    );
    await notifyMaker(db, id, { event: "refunded", note }, `refund:${id}`);
    return ok(
      `Refund ${refund.refund_id} created (${refund.status}). The maker was emailed.`,
    );
  } catch (error) {
    await db.productLaunch.update({
      where: { id },
      data: { issue: launch.issue },
    });
    const message = error instanceof Error ? error.message : String(error);
    await log(db, adminId, "launch.refund_failed", id, message);
    return fail("Dodo refused the refund: " + message);
  }
}

/**
 * A bundled directory order that has started, or was partly refunded, keeps
 * its share of the payment: only the launch's share may be refunded.
 */
async function bundledOrderContinues(checkoutId: string | null) {
  if (!checkoutId) return false;
  const order = await db.directoryOrder.findUnique({
    where: { checkoutId },
    select: { id: true, status: true, refundedCents: true },
  });
  if (!order) return false;
  if (order.status === "refunded" || order.refundedCents > 0) return true;
  return order.status === "paid" && (await orderProgress(db, order.id)).started;
}

/** The money is already back, so a failure here must not undo the refund. */
async function stopBundledOrder(checkoutId: string | null) {
  try {
    await cancelBundledOrder(checkoutId);
  } catch (error) {
    console.error("Refunded launch's directory order is still open.", error);
  }
}

/** Records a refund made outside the app, e.g. in the Dodo dashboard. */
export async function markRefunded(adminId: string, id: string, note: string) {
  const { count } = await db.productLaunch.updateMany({
    where: {
      id,
      published: false,
      refundId: null,
      // A plain NOT would also skip launches whose issue is NULL.
      OR: [{ issue: null }, { issue: { not: REFUNDING } }],
    },
    data: { issue: REFUNDED, refundId: "manual" },
  });
  if (!count)
    return fail(
      "Only launches that aren’t live and aren’t refunded can be marked refunded.",
    );
  const launch = await db.productLaunch.findUnique({
    where: { id },
    select: { checkoutId: true },
  });
  if (!(await bundledOrderContinues(launch?.checkoutId ?? null)))
    await stopBundledOrder(launch?.checkoutId ?? null);
  await log(db, adminId, "launch.mark_refunded", id, note);
  await notifyMaker(db, id, { event: "refunded", note }, `refund:${id}`);
  return ok("Marked as refunded. The maker was emailed.");
}

export async function removeComment(adminId: string, commentId: string) {
  const comment = await db.productComment.findUnique({
    where: { id: commentId },
    select: { productId: true, body: true },
  });
  if (!comment) return fail("That comment was already deleted.");
  const result = await deleteComment(comment.productId, commentId, adminId, {
    asAdmin: true,
  });
  if (result !== "deleted") return fail("That comment was already deleted.");
  await closeReports(db, "comment", commentId);
  await log(
    db,
    adminId,
    "comment.delete",
    commentId,
    comment.body.slice(0, 200),
  );
  return ok("Comment and its replies deleted.");
}

export async function setDirectoryStatus(
  adminId: string,
  id: string,
  status: DirectoryStatus,
  note: string,
  notify = false,
) {
  return db.$transaction(async (tx) => {
    const request = await tx.directorySubmission.findUnique({
      where: { id },
      select: { status: true, email: true, productName: true, website: true },
    });
    if (!request) return fail("Request not found.");
    await tx.directorySubmission.update({
      where: { id },
      data: {
        status,
        note: note || null,
        handledAt: status === "new" ? null : new Date(),
      },
    });
    await log(tx, adminId, "directory." + status, id, note);
    // Each outcome is emailed at most once, however often the row is saved.
    if (notify && (status === "done" || status === "rejected")) {
      const { count } = await tx.emailNotification.createMany({
        data: [
          {
            toEmail: request.email,
            kind: "directory_request",
            dedupeKey: `directory:${id}:${status}`,
            payload: {
              status,
              productName: request.productName,
              website: request.website,
              note,
            } satisfies DirectoryRequestPayload,
          },
        ],
        skipDuplicates: true,
      });
      return ok(
        count
          ? `Request updated. ${request.email} was emailed.`
          : `Request updated. ${request.email} was already emailed about this.`,
      );
    }
    return ok("Request updated.");
  });
}

/** Puts a failed notification email back in the queue. */
export async function retryEmail(adminId: string, id: string) {
  const { count } = await db.emailNotification.updateMany({
    where: { id, status: "failed" },
    data: { status: "pending", attempts: 0, error: null },
  });
  if (!count) return fail("Only failed emails can be retried.");
  await log(db, adminId, "email.retry", id);
  return ok("Email queued again.");
}

/** Deletes the sample products shown before real launches exist. */
export async function removeSampleProducts(adminId: string) {
  const { count } = await db.catalogListing.deleteMany({
    where: { kind: "product", sample: true },
  });
  refreshCatalog();
  await log(
    db,
    adminId,
    "catalog.remove_samples",
    "product",
    `${count} removed`,
  );
  return ok(`${count} sample products removed.`);
}

export async function adminOverview() {
  const week = new Date(launchWeek());
  const now = Date.now();
  const [
    liveThisWeek,
    live,
    awaitingPayment,
    needsRefund,
    hidden,
    newRequests,
    comments24h,
    users7d,
    failedEmails,
    samples,
    openReports,
    actions,
  ] = await Promise.all([
    db.catalogListing.count({
      where: {
        kind: "product",
        sample: false,
        launchedAt: { gte: week, lt: new Date(week.getTime() + WEEK_MS) },
      },
    }),
    db.productLaunch.count({ where: { published: true } }),
    db.productLaunch.count({
      where: { published: false, checkoutId: { not: null }, issue: null },
    }),
    db.productLaunch.count({ where: { issue: "duplicate_after_payment" } }),
    db.productLaunch.count({ where: { issue: REMOVED } }),
    db.directorySubmission.count({ where: { status: "new" } }),
    db.productComment.count({
      where: { createdAt: { gte: new Date(now - DAY) } },
    }),
    db.user.count({ where: { createdAt: { gte: new Date(now - 7 * DAY) } } }),
    db.emailNotification.count({
      where: { status: "failed", createdAt: { gte: new Date(now - 7 * DAY) } },
    }),
    db.catalogListing.count({ where: { kind: "product", sample: true } }),
    db.productReport.count({ where: { status: "open" } }),
    db.adminAction.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        action: true,
        targetId: true,
        note: true,
        createdAt: true,
        admin: { select: { email: true } },
      },
    }),
  ]);
  return {
    liveThisWeek,
    live,
    awaitingPayment,
    needsRefund,
    hidden,
    newRequests,
    comments24h,
    users7d,
    failedEmails,
    samples,
    openReports,
    actions,
  };
}

export const LAUNCH_FILTERS = {
  all: {},
  live: { published: true },
  refund: { issue: "duplicate_after_payment" },
  awaiting: { published: false, checkoutId: { not: null }, issue: null },
  hidden: { issue: REMOVED },
  refunded: { issue: REFUNDED },
  failed: { issue: "checkout_failed" },
} satisfies Record<string, Prisma.ProductLaunchWhereInput>;
export type LaunchFilter = keyof typeof LAUNCH_FILTERS;

function search(q: string, fields: string[]) {
  return q
    ? {
        OR: fields.map((field) => ({
          [field]: { contains: q, mode: "insensitive" as const },
        })),
      }
    : {};
}

export async function listLaunches(
  filter: LaunchFilter,
  q: string,
  page: number,
) {
  const where: Prisma.ProductLaunchWhereInput = {
    ...LAUNCH_FILTERS[filter],
    ...search(q, ["name", "website", "id"]),
  };
  const [rows, total] = await Promise.all([
    db.productLaunch.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        website: true,
        plan: true,
        total: true,
        published: true,
        issue: true,
        paymentId: true,
        refundId: true,
        scheduledWeek: true,
        createdAt: true,
        userId: true,
        _count: { select: { votes: true, comments: true } },
      },
    }),
    db.productLaunch.count({ where }),
  ]);
  const makers = new Map(
    (
      await db.user.findMany({
        where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
        select: { id: true, email: true, name: true },
      })
    ).map((user) => [user.id, user]),
  );
  return {
    rows: rows.map((row) => ({
      ...row,
      user: makers.get(row.userId) ?? { email: "(deleted user)", name: null },
    })),
    total,
  };
}

export async function listComments(q: string, page: number) {
  const where: Prisma.ProductCommentWhereInput = q
    ? {
        OR: [
          { body: { contains: q, mode: "insensitive" } },
          { user: { email: { contains: q, mode: "insensitive" } } },
          { product: { name: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};
  const [rows, total] = await Promise.all([
    db.productComment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        body: true,
        createdAt: true,
        parentId: true,
        user: { select: { name: true, email: true } },
        product: { select: { id: true, name: true } },
        _count: { select: { replies: true } },
      },
    }),
    db.productComment.count({ where }),
  ]);
  return { rows, total };
}

export async function listDirectoryRequests(
  status: DirectoryStatus | "all",
  q: string,
  page: number,
) {
  const where: Prisma.DirectorySubmissionWhereInput = {
    ...(status === "all" ? {} : { status }),
    ...search(q, ["productName", "website", "email", "directorySlug"]),
  };
  const [rows, total] = await Promise.all([
    db.directorySubmission.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.directorySubmission.count({ where }),
  ]);
  return { rows, total };
}

export async function listEmails(status: "failed" | "all", page: number) {
  const where: Prisma.EmailNotificationWhereInput =
    status === "failed" ? { status: "failed" } : {};
  const [rows, total, counts] = await Promise.all([
    db.emailNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        kind: true,
        status: true,
        error: true,
        attempts: true,
        createdAt: true,
        sentAt: true,
        toEmail: true,
        user: { select: { email: true } },
        product: { select: { id: true, name: true } },
      },
    }),
    db.emailNotification.count({ where }),
    db.emailNotification.groupBy({
      by: ["status"],
      where: { createdAt: { gte: new Date(Date.now() - 7 * DAY) } },
      _count: { _all: true },
    }),
  ]);
  return {
    rows,
    total,
    counts: Object.fromEntries(
      counts.map((row) => [row.status, row._count._all]),
    ),
  };
}

export const REPORT_STATUSES = ["open", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Closes a report without any other change (resolved or dismissed). */
export async function closeReport(
  adminId: string,
  id: string,
  status: "resolved" | "dismissed",
) {
  const { count } = await db.productReport.updateMany({
    where: { id, status: "open" },
    data: { status, resolvedAt: new Date() },
  });
  if (!count) return fail("That report was already closed.");
  await log(db, adminId, "report." + status, id);
  return ok(status === "resolved" ? "Report resolved." : "Report dismissed.");
}

export async function listReports(status: ReportStatus | "all", page: number) {
  const where: Prisma.ProductReportWhereInput =
    status === "all" ? {} : { status };
  const [rows, total] = await Promise.all([
    db.productReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        details: true,
        status: true,
        createdAt: true,
        reporter: { select: { email: true } },
        product: { select: { id: true, name: true, published: true } },
      },
    }),
    db.productReport.count({ where }),
  ]);
  const commentIds = rows
    .filter((row) => row.targetType === "comment")
    .map((row) => row.targetId);
  const comments = new Map(
    (
      await db.productComment.findMany({
        where: { id: { in: commentIds } },
        select: { id: true, body: true, user: { select: { email: true } } },
      })
    ).map((comment) => [comment.id, comment]),
  );
  return {
    rows: rows.map((row) => ({
      ...row,
      comment:
        row.targetType === "comment"
          ? (comments.get(row.targetId) ?? null)
          : null,
    })),
    total,
  };
}
