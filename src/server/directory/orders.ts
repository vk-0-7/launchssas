import { wakeWorker } from "~/server/worker-wake";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  DIRECTORY_PLANS,
  ORDER_PLANS,
  ORDER_PLAN_IDS,
  type DirectoryPlan,
} from "~/config/directory-service";
import { MIN_DIRECTORY_DESCRIPTION, websiteURL } from "~/lib/launch";
import { siteKey } from "~/lib/site-key";
import { db } from "~/server/db";
import { normalizeLaunchImage } from "~/server/launch-images";
import { isUniqueViolation } from "~/server/publish";
import { orderSites, sitesForOrder } from "./sites";

const image = z
  .string()
  .max(650000)
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/);
const optionalUrl = z.union([z.literal(""), websiteURL]).default("");

export const orderInput = z.strictObject({
  plan: z.enum(ORDER_PLAN_IDS).default("starter"),
  website: websiteURL,
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().min(1).max(80),
  description: z.string().trim().min(MIN_DIRECTORY_DESCRIPTION).max(2000),
  category: z.string().trim().min(1).max(60),
  logo: image,
  screenshot: z.union([z.literal(""), image]).default(""),
  details: z
    .strictObject({
      pricing: z.string().trim().max(40).default(""),
      tags: z.string().trim().max(160).default(""),
      twitter: optionalUrl,
      makerName: z.string().trim().max(80).default(""),
    })
    .default({ pricing: "", tags: "", twitter: "", makerName: "" }),
});
export type OrderInput = z.infer<typeof orderInput>;

export type CreateOrderResult =
  | { ok: true; id: string }
  | { ok: false; reason: "bad_image" | "taken" | "yours"; orderId?: string };

/**
 * Saves an unpaid order. A website with a paid order can't be ordered again,
 * by anyone, so two people never submit the same product.
 */
export async function createOrder(
  userId: string,
  input: OrderInput,
): Promise<CreateOrderResult> {
  const paid = await db.directoryOrder.findFirst({
    where: { siteKey: siteKey(input.website), status: "paid" },
    select: { id: true, userId: true },
  });
  if (paid)
    return paid.userId === userId
      ? { ok: false, reason: "yours", orderId: paid.id }
      : { ok: false, reason: "taken" };
  let logo: string;
  let screenshot: string | null = null;
  try {
    logo = await normalizeLaunchImage(input.logo, true);
    if (input.screenshot)
      screenshot = await normalizeLaunchImage(input.screenshot, false);
  } catch {
    return { ok: false, reason: "bad_image" };
  }
  const order = await db.directoryOrder.create({
    data: {
      userId,
      website: input.website,
      name: input.name,
      tagline: input.tagline,
      description: input.description,
      category: input.category,
      logo,
      screenshot,
      details: input.details,
      priceCents: ORDER_PLANS[input.plan].price * 100,
      directoryLimit: ORDER_PLANS[input.plan].directoryCount,
    },
    select: { id: true },
  });
  return { ok: true, id: order.id };
}

/**
 * Marks an order paid and queues tasks up to its purchased limit. Idempotent: a
 * repeated webhook does nothing. If someone else's order for the same
 * website was paid first, the order is flagged for a refund instead.
 */
export async function markOrderPaid(
  orderId: string,
  paymentId: string | null,
): Promise<"paid" | "already" | "duplicate"> {
  const sites = await orderSites();
  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.directoryOrder.findUnique({
        where: { id: orderId },
        select: {
          status: true,
          issue: true,
          directoryLimit: true,
          priceCents: true,
        },
      });
      if (!order) throw new Error("Directory order not found.");
      if (order.status !== "pending_payment" || order.issue) return "already";
      const paid = await tx.directoryOrder.update({
        where: { id: orderId },
        data: { status: "paid", paymentId, paidAt: new Date() },
        select: { userId: true, name: true },
      });
      const inbox = await tx.listingInbox.findUnique({
        where: { userId: paid.userId },
        select: { status: true },
      });
      // Already set up from an earlier order? Then there's nothing to ask.
      // A free order only uses open forms, so it never needs an email.
      if (inbox?.status !== "verified" && order.priceCents > 0)
        await tx.emailNotification.createMany({
          data: [
            {
              userId: paid.userId,
              kind: "directory_order",
              dedupeKey: `directory-order:${orderId}:paid`,
              payload: { event: "paid", orderId, productName: paid.name },
            },
          ],
          skipDuplicates: true,
        });
      await tx.directoryTask.createMany({
        data: sitesForOrder(sites, order.priceCents)
          .slice(0, order.directoryLimit)
          .map((site) => ({
            orderId,
            siteDomain: site.domain,
          })),
        skipDuplicates: true,
      });
      return "paid" as const;
    });
    if (result === "paid") await wakeWorker();
    return result;
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await db.directoryOrder.updateMany({
      where: { id: orderId, status: "pending_payment" },
      data: { issue: "duplicate_after_payment", paymentId },
    });
    return "duplicate";
  }
}

export type FreeOrderResult =
  | CreateOrderResult
  | { ok: false; reason: "had_free"; orderId: string };

/**
 * A free order has no checkout: its checkoutId is this prefix and its id.
 * It stays after an upgrade, so an account gets the gift only once.
 */
export const FREE_CHECKOUT = "free:";
export const isFreeGift = (checkoutId: string | null) =>
  !!checkoutId?.startsWith(FREE_CHECKOUT);

/** The free gift: saves the order and starts it at once, with no payment. */
export async function claimFreeOrder(
  userId: string,
  input: OrderInput,
): Promise<FreeOrderResult> {
  const earlier = await db.directoryOrder.findFirst({
    where: { userId, checkoutId: { startsWith: FREE_CHECKOUT } },
    select: { id: true, status: true },
  });
  // An earlier attempt that never started (another website won) is retried.
  if (earlier?.status === "paid")
    return { ok: false, reason: "had_free", orderId: earlier.id };
  if (earlier) await db.directoryOrder.delete({ where: { id: earlier.id } });
  const result = await createOrder(userId, { ...input, plan: "free" });
  if (!result.ok) return result;
  await db.directoryOrder.update({
    where: { id: result.id },
    data: { checkoutId: `${FREE_CHECKOUT}${result.id}` },
  });
  if ((await markOrderPaid(result.id, null)) === "duplicate")
    return { ok: false, reason: "taken" };
  return result;
}

/**
 * A free order bought a paid plan from its dashboard: that plan's
 * directories are added on top of the free ones, and the order joins the
 * paid queue. Idempotent per payment. A free order is upgraded once, so a
 * second payment for it is logged for a refund instead.
 */
export async function upgradeFreeOrder(
  orderId: string,
  plan: DirectoryPlan,
  paymentId: string,
): Promise<"upgraded" | "already" | "not_free"> {
  const sites = await orderSites();
  const { price, directoryCount } = DIRECTORY_PLANS[plan];
  const result = await db.$transaction(async (tx) => {
    const order = await tx.directoryOrder.findUnique({
      where: { id: orderId },
      select: {
        status: true,
        issue: true,
        priceCents: true,
        paymentId: true,
        checkoutId: true,
        userId: true,
        name: true,
      },
    });
    if (!order) throw new Error("Directory order not found.");
    if (order.paymentId === paymentId) return "already";
    if (
      order.status !== "paid" ||
      order.issue ||
      order.priceCents !== 0 ||
      !isFreeGift(order.checkoutId)
    ) {
      console.error(
        `Upgrade payment ${paymentId} for directory order ${orderId} can't apply: the order isn't a running free order. Refund needed.`,
      );
      return "not_free";
    }
    const used = new Set(
      (
        await tx.directoryTask.findMany({
          where: { orderId },
          select: { siteDomain: true },
        })
      ).map((row) => row.siteDomain),
    );
    const added = sites
      .filter((site) => !used.has(site.domain))
      .slice(0, directoryCount);
    await tx.directoryTask.createMany({
      data: added.map((site) => ({ orderId, siteDomain: site.domain })),
      skipDuplicates: true,
    });
    await tx.directoryOrder.update({
      where: { id: orderId },
      data: {
        priceCents: price * 100,
        directoryLimit: { increment: directoryCount },
        // The real payment, so the admin page can refund it.
        paymentId,
        // Joins the paid queue from now, behind orders paid earlier.
        paidAt: new Date(),
        completedAt: null,
      },
    });
    const inbox = await tx.listingInbox.findUnique({
      where: { userId: order.userId },
      select: { status: true },
    });
    // Paid directories include sign-up sites: ask for an email now.
    if (inbox?.status !== "verified")
      await tx.emailNotification.createMany({
        data: [
          {
            userId: order.userId,
            kind: "directory_order",
            dedupeKey: `directory-order:${orderId}:upgraded`,
            payload: { event: "paid", orderId, productName: order.name },
          },
        ],
        skipDuplicates: true,
      });
    return "upgraded";
  });
  if (result === "upgraded") await wakeWorker();
  return result;
}

/**
 * A Premium + directories launch was refunded: its directory order, which
 * shares the launch's checkout, stops too. Submissions already made stay.
 */
export async function cancelBundledOrder(checkoutId: string | null) {
  if (!checkoutId) return;
  await db.$transaction(async (tx) => {
    const order = await tx.directoryOrder.findUnique({
      where: { checkoutId },
      select: { id: true },
    });
    if (!order) return;
    await tx.directoryOrder.update({
      where: { id: order.id },
      data: { status: "refunded", issue: null },
    });
    await tx.directoryTask.updateMany({
      where: { orderId: order.id, status: { in: ["queued", "needs_manual"] } },
      data: { status: "skipped", reason: "refunded" },
    });
  });
}

/**
 * A directory swapped out of an order (it needed a person). Kept for the
 * admins and so it isn't picked again, but customers never see it.
 */
export const REPLACED = "replaced";

const HUMAN_CHECK = "human_check";
/** Note on a CAPTCHA directory set aside for a person at the end. */
export const SET_ASIDE = "Needs a person; set aside for the end.";

/**
 * Takes a directory the agent can't finish out of its order and adds the
 * best directory the order doesn't have yet, so the customer still gets the
 * number they paid for. Returns the new directory, or null when there is
 * none left (or the order is no longer running), in which case the task
 * shows as couldn't list.
 */
export async function replaceTask(taskId: string, reason: string) {
  const sites = await orderSites();
  return db.$transaction(async (tx) => {
    const task = await tx.directoryTask.findUnique({
      where: { id: taskId },
      select: {
        orderId: true,
        status: true,
        order: { select: { status: true, priceCents: true } },
      },
    });
    if (!task || task.status === REPLACED) return null;
    const paid = task.order.status === "paid";
    const used = new Set(
      (
        await tx.directoryTask.findMany({
          where: { orderId: task.orderId },
          select: { siteDomain: true },
        })
      ).map((row) => row.siteDomain),
    );
    const next = paid
      ? sitesForOrder(sites, task.order.priceCents).find(
          (site) => !used.has(site.domain),
        )
      : undefined;
    if (next) {
      // A CAPTCHA directory is set aside (hidden from the customer like any
      // replaced one) and comes back for a person if the order runs out.
      await tx.directoryTask.update({
        where: { id: taskId },
        data: {
          status: REPLACED,
          reason,
          claimedAt: null,
          note:
            reason === HUMAN_CHECK
              ? `${SET_ASIDE} Replaced by ${next.domain}`
              : `Replaced by ${next.domain}`,
        },
      });
      await tx.directoryTask.create({
        data: { orderId: task.orderId, siteDomain: next.domain },
      });
      return next.domain;
    }
    // No directory left. A CAPTCHA one now waits for a person.
    if (reason === HUMAN_CHECK && paid) {
      await tx.directoryTask.update({
        where: { id: taskId },
        data: {
          status: "needs_manual",
          reason,
          claimedAt: null,
          note: null,
        },
      });
      return null;
    }
    // Otherwise one set aside earlier for a person takes its place.
    const setAside = paid
      ? await tx.directoryTask.findFirst({
          where: {
            orderId: task.orderId,
            status: REPLACED,
            reason: HUMAN_CHECK,
          },
          orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
          select: { id: true, siteDomain: true },
        })
      : null;
    await tx.directoryTask.update({
      where: { id: taskId },
      data: setAside
        ? {
            status: REPLACED,
            reason,
            claimedAt: null,
            note: `Replaced by ${setAside.siteDomain} (needs a person)`,
          }
        : { status: "failed", reason, claimedAt: null, note: null },
    });
    if (!setAside) return null;
    await tx.directoryTask.update({
      where: { id: setAside.id },
      data: {
        status: "needs_manual",
        reason: HUMAN_CHECK,
        claimedAt: null,
        note: null,
      },
    });
    return setAside.siteDomain;
  });
}

/** Customer-facing groups for task statuses. */
export const TASK_GROUPS = {
  queued: "progress",
  running: "progress",
  needs_manual: "progress",
  submitted: "review",
  live: "live",
  failed: "failed",
  skipped: "failed",
} as const satisfies Record<string, "progress" | "review" | "live" | "failed">;

export function taskGroup(status: string) {
  return TASK_GROUPS[status as keyof typeof TASK_GROUPS] ?? "progress";
}

export async function listOrders(userId: string) {
  const orders = await db.directoryOrder.findMany({
    where: {
      userId,
      OR: [{ status: { not: "pending_payment" } }, { issue: { not: null } }],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      website: true,
      logo: true,
      status: true,
      issue: true,
      paidAt: true,
      completedAt: true,
    },
  });
  const counts = await db.directoryTask.groupBy({
    by: ["orderId", "status"],
    where: {
      orderId: { in: orders.map((order) => order.id) },
      status: { not: REPLACED },
    },
    _count: { _all: true },
  });
  return orders.map((order) => {
    const summary = { progress: 0, review: 0, live: 0, failed: 0, total: 0 };
    for (const row of counts)
      if (row.orderId === order.id) {
        summary[taskGroup(row.status)] += row._count._all;
        summary.total += row._count._all;
      }
    return { ...order, summary };
  });
}

export async function loadOrder(id: string, userId: string) {
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return null;
  const order = await db.directoryOrder.findFirst({
    where: { id, userId },
    include: {
      tasks: {
        where: { status: { not: REPLACED } },
        select: {
          id: true,
          siteDomain: true,
          status: true,
          attempts: true,
          reason: true,
          note: true,
          listingUrl: true,
          submittedAt: true,
          liveAt: true,
          checkedAt: true,
          updatedAt: true,
        },
        orderBy: [{ updatedAt: "desc" }],
      },
    },
  });
  if (!order) return null;
  const names = new Map(
    (
      await db.submissionSite.findMany({
        where: { domain: { in: order.tasks.map((task) => task.siteDomain) } },
        select: { domain: true, name: true, access: true },
      })
    ).map((site) => [site.domain, site]),
  );
  return {
    ...order,
    tasks: order.tasks.map((task) => ({
      ...task,
      siteName: names.get(task.siteDomain)?.name ?? task.siteDomain,
      access: names.get(task.siteDomain)?.access ?? "open",
    })),
  };
}

/** What a customer can still change while submissions are running. */
export const orderDetailsInput = z.strictObject({
  tagline: z.string().trim().min(1).max(80),
  description: z.string().trim().min(MIN_DIRECTORY_DESCRIPTION).max(2000),
  tags: z.string().trim().max(160),
  twitter: z.union([z.literal(""), websiteURL]),
  makerName: z.string().trim().max(80),
  // Optional, so an older form that doesn't send them keeps what's saved.
  city: z.string().trim().max(80).optional(),
  pricing: z.string().trim().max(40).optional(),
  phone: z.union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(/^\+?[\d\s().-]{7,24}$/),
  ]),
  address: z.string().trim().max(200),
});
export type OrderDetails = z.infer<typeof orderDetailsInput>;

/** Updates the details used for directories that aren't submitted yet. */
export async function updateOrderDetails(
  id: string,
  userId: string,
  { tagline, description, ...extra }: OrderDetails,
) {
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return false;
  return db.$transaction(async (tx) => {
    const order = await tx.directoryOrder.findFirst({
      where: { id, userId, status: "paid", completedAt: null },
      select: { details: true },
    });
    if (!order) return false;
    await tx.directoryOrder.update({
      where: { id },
      data: {
        tagline,
        description,
        details: { ...(order.details as Prisma.JsonObject), ...extra },
      },
    });
    return true;
  });
}

/** When every task has ended, the order is complete. */
export async function completeOrderIfDone(
  tx: Prisma.TransactionClient | typeof db,
  orderId: string,
) {
  const open = await tx.directoryTask.count({
    where: {
      orderId,
      status: { in: ["queued", "running", "needs_manual"] },
    },
  });
  if (open) return false;
  const { count } = await tx.directoryOrder.updateMany({
    where: { id: orderId, completedAt: null, status: "paid" },
    data: { completedAt: new Date() },
  });
  if (!count) return false;
  const order = await tx.directoryOrder.findUniqueOrThrow({
    where: { id: orderId },
    select: { userId: true, name: true, checkoutId: true, priceCents: true },
  });
  // A free order that was upgraded finishes twice: once per part.
  const upgraded = isFreeGift(order.checkoutId) && order.priceCents > 0;
  const counts = await tx.directoryTask.groupBy({
    by: ["status"],
    where: { orderId, status: { not: REPLACED } },
    _count: { _all: true },
  });
  const total = (group: string) =>
    counts
      .filter((row) => taskGroup(row.status) === group)
      .reduce((sum, row) => sum + row._count._all, 0);
  await tx.emailNotification.createMany({
    data: [
      {
        userId: order.userId,
        kind: "directory_order",
        dedupeKey: `directory-order:${orderId}:done${upgraded ? ":upgraded" : ""}`,
        payload: {
          event: "done",
          orderId,
          productName: order.name,
          live: total("live"),
          review: total("review"),
          failed: total("failed"),
        },
      },
    ],
    skipDuplicates: true,
  });
  return true;
}
