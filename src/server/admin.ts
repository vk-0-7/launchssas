import type { Prisma } from "@prisma/client";
import { env } from "~/env";
import { launchWeek, WEEK_MS } from "~/lib/launch-week";
import { db } from "~/server/db";
import { dodo } from "~/server/dodo";
import type {
  DirectoryRequestPayload,
  LaunchStatusPayload,
} from "~/server/email-notifications";
import { deleteComment } from "~/server/engagement";
import { isUniqueViolation, lockWebsite } from "~/server/publish";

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

function log(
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
      where: { slug: id, kind: "product" },
      data: { kind: "hidden-product" },
    });
    await log(tx, adminId, "launch.hide", id, note);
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
        select: { website: true },
      });
      if (!launch)
        return fail("Only launches hidden by an admin can be restored.");
      await lockWebsite(tx, launch.website);
      const other = await tx.productLaunch.findFirst({
        where: { website: launch.website, published: true },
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
      await tx.catalogListing.updateMany({
        where: { slug: id, kind: "hidden-product" },
        data: { kind: "product" },
      });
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
 * Refunds a launch's payment in full through Dodo. Only for launches that
 * aren't live; hide a live one first. The row is claimed before calling Dodo
 * so a double click can't refund twice.
 */
export async function refundLaunch(adminId: string, id: string, note: string) {
  const launch = await db.productLaunch.findUnique({
    where: { id },
    select: {
      published: true,
      paymentId: true,
      refundId: true,
      issue: true,
      total: true,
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
    const refund = await dodo().refunds.create({
      payment_id: launch.paymentId,
      reason: note || "Launch could not be listed on ListMySaaS.",
    });
    await db.productLaunch.update({
      where: { id },
      data: { issue: REFUNDED, refundId: refund.refund_id },
    });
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

/** Records a refund made outside the app, e.g. in the Dodo dashboard. */
export async function markRefunded(adminId: string, id: string, note: string) {
  const { count } = await db.productLaunch.updateMany({
    where: { id, published: false, refundId: null, NOT: { issue: REFUNDING } },
    data: { issue: REFUNDED, refundId: "manual" },
  });
  if (!count)
    return fail(
      "Only launches that aren’t live and aren’t refunded can be marked refunded.",
    );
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
