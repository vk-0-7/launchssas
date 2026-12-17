import type { Prisma } from "@prisma/client";
import { db } from "~/server/db";
import { log, PAGE_SIZE, type ActionResult } from "~/server/admin";
import { dodo } from "~/server/dodo";
import { completeOrderIfDone } from "./orders";
import { open } from "./secret-box";

const ok = (message: string): ActionResult => ({ ok: true, message });
const fail = (message: string): ActionResult => ({ ok: false, message });

export const SUBMISSION_FILTERS = [
  "needs_manual",
  "running",
  "queued",
  "submitted",
  "live",
  "failed",
] as const;
export type SubmissionFilter = (typeof SUBMISSION_FILTERS)[number];

export async function listSubmissionTasks(
  filter: SubmissionFilter,
  page: number,
  q = "",
) {
  const where: Prisma.DirectoryTaskWhereInput = {
    status: filter === "failed" ? { in: ["failed", "skipped"] } : filter,
    ...(q
      ? {
          OR: [
            { siteDomain: { contains: q, mode: "insensitive" } },
            { order: { name: { contains: q, mode: "insensitive" } } },
            { order: { website: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.directoryTask.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        siteDomain: true,
        status: true,
        reason: true,
        note: true,
        listingUrl: true,
        attempts: true,
        log: true,
        proof: true,
        updatedAt: true,
        order: {
          select: {
            id: true,
            userId: true,
            name: true,
            website: true,
            tagline: true,
            description: true,
            category: true,
            details: true,
            user: { select: { email: true } },
          },
        },
      },
    }),
    db.directoryTask.count({ where }),
  ]);
  const [sites, inboxes] = await Promise.all([
    db.submissionSite.findMany({
      where: { domain: { in: rows.map((row) => row.siteDomain) } },
      select: { domain: true, name: true, access: true },
    }),
    db.listingInbox.findMany({
      where: { userId: { in: rows.map((row) => row.order.userId) } },
      select: { userId: true, listingEmail: true, status: true },
    }),
  ]);
  const siteBy = new Map(sites.map((site) => [site.domain, site]));
  const inboxBy = new Map(inboxes.map((inbox) => [inbox.userId, inbox]));
  return {
    total,
    rows: rows.map((row) => ({
      ...row,
      site: siteBy.get(row.siteDomain) ?? null,
      listingEmail:
        inboxBy.get(row.order.userId)?.status === "verified"
          ? inboxBy.get(row.order.userId)!.listingEmail
          : null,
    })),
  };
}

export type TaskAction = "submitted" | "live" | "failed" | "retry" | "skip";

/** An admin finishes (or re-queues) a directory the agent couldn't do. */
export async function resolveTask(
  adminId: string,
  taskId: string,
  action: TaskAction,
  listingUrl: string,
  note: string,
): Promise<ActionResult> {
  const task = await db.directoryTask.findUnique({
    where: { id: taskId },
    select: { orderId: true, status: true, siteDomain: true },
  });
  if (!task) return fail("Task not found.");
  if (task.status === "running")
    return fail(
      "The agent is working on this one right now. Try again shortly.",
    );
  const url =
    listingUrl && URL.canParse(listingUrl) && /^https?:/.test(listingUrl)
      ? listingUrl
      : null;
  if (action === "live" && !url)
    return fail("Add the listing URL to mark it live.");
  const now = new Date();
  const data: Prisma.DirectoryTaskUpdateManyMutationInput =
    action === "retry"
      ? { status: "queued", runAfter: now, attempts: 0, reason: null }
      : action === "skip"
        ? { status: "skipped", reason: "skipped" }
        : action === "failed"
          ? { status: "failed", reason: "declined" }
          : {
              status: action,
              reason: null,
              listingUrl: url,
              submittedAt: now,
              liveAt: action === "live" ? now : null,
            };
  // Only if the agent hasn't picked it up since the check above.
  const { count } = await db.directoryTask.updateMany({
    where: { id: taskId, status: { not: "running" } },
    data: { ...data, ...(note ? { note: note.slice(0, 300) } : {}) },
  });
  if (!count)
    return fail(
      "The agent is working on this one right now. Try again shortly.",
    );
  await log(
    db,
    adminId,
    `directory.task_${action}`,
    taskId,
    `${task.siteDomain} ${url ?? ""} ${note}`.trim(),
  );
  if (action !== "retry") await completeOrderIfDone(db, task.orderId);
  return ok(
    action === "retry"
      ? "Sent back to the agent."
      : `Marked ${action === "skip" ? "skipped" : action}.`,
  );
}

/** The directory login the agent created, for finishing a task by hand. */
export async function revealLogin(adminId: string, taskId: string) {
  const task = await db.directoryTask.findUnique({
    where: { id: taskId },
    select: { siteDomain: true, order: { select: { userId: true } } },
  });
  if (!task) return null;
  const account = await db.directoryAccount.findFirst({
    where: { userId: task.order.userId, siteDomain: task.siteDomain },
    orderBy: { createdAt: "desc" },
  });
  if (!account) return { email: null, password: null };
  await log(db, adminId, "directory.reveal_login", taskId, task.siteDomain);
  try {
    return { email: account.email, password: open(account.secret) };
  } catch {
    return { email: account.email, password: null };
  }
}

export const SITE_MODES = ["auto", "manual", "off"] as const;

export async function listSites(q: string, page: number) {
  const where: Prisma.SubmissionSiteWhereInput = q
    ? {
        OR: [
          { domain: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const [rows, total] = await Promise.all([
    db.submissionSite.findMany({
      where,
      orderBy: [{ failures: "desc" }, { domain: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.submissionSite.count({ where }),
  ]);
  return { rows, total };
}

export async function setSiteMode(
  adminId: string,
  domain: string,
  mode: (typeof SITE_MODES)[number],
  notes: string,
): Promise<ActionResult> {
  const { count } = await db.submissionSite.updateMany({
    where: { domain },
    data: {
      mode,
      modeOverride: true,
      ...(mode === "auto" ? { reason: null, failures: 0 } : {}),
      notes: notes || null,
    },
  });
  if (!count) return fail("Directory not found.");
  await log(
    db,
    adminId,
    "directory.site_mode",
    domain,
    `${mode} ${notes}`.trim(),
  );
  return ok(`${domain} is now ${mode}. Queued tasks follow within a minute.`);
}

/** Orders that need a refund because someone else's order won the URL. */
export async function listOrderRefunds() {
  return db.directoryOrder.findMany({
    where: { issue: "duplicate_after_payment", status: "pending_payment" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      website: true,
      paymentId: true,
      priceCents: true,
      createdAt: true,
      user: { select: { email: true } },
    },
  });
}

export async function refundOrder(
  adminId: string,
  id: string,
  manual: boolean,
): Promise<ActionResult> {
  const order = await db.directoryOrder.findUnique({
    where: { id },
    select: { status: true, issue: true, paymentId: true },
  });
  if (!order || order.issue !== "duplicate_after_payment")
    return fail("Only orders flagged for a refund can be refunded here.");
  if (!manual) {
    if (!order.paymentId)
      return fail("No payment id; refund it in Dodo, then mark it refunded.");
    const { count } = await db.directoryOrder.updateMany({
      where: { id, issue: "duplicate_after_payment" },
      data: { issue: "refunding" },
    });
    if (!count)
      return fail("The order changed meanwhile. Reload and try again.");
    try {
      const refund = await dodo().refunds.create({
        payment_id: order.paymentId,
        reason: "This website was already submitted by another order.",
      });
      await db.directoryOrder.update({
        where: { id },
        data: { issue: null, status: "refunded" },
      });
      await log(
        db,
        adminId,
        "directory.order_refund",
        id,
        `${refund.refund_id} (${refund.status})`,
      );
      return ok(`Refund ${refund.refund_id} created (${refund.status}).`);
    } catch (error) {
      await db.directoryOrder.update({
        where: { id },
        data: { issue: "duplicate_after_payment" },
      });
      return fail(
        "Dodo refused the refund: " +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }
  await db.directoryOrder.update({
    where: { id },
    data: { issue: null, status: "refunded" },
  });
  await log(db, adminId, "directory.order_mark_refunded", id);
  return ok("Marked refunded.");
}

export async function submissionOverview() {
  const [needsManual, queued, refunds] = await Promise.all([
    db.directoryTask.count({ where: { status: "needs_manual" } }),
    db.directoryTask.count({ where: { status: "queued" } }),
    db.directoryOrder.count({ where: { issue: "duplicate_after_payment" } }),
  ]);
  return { needsManual, queued, refunds };
}
