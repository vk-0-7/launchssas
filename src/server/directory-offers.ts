import { Prisma } from "@prisma/client";
import { absoluteUrl } from "~/config/site";
import {
  DIRECTORY_PLAN_IDS,
  DIRECTORY_PLANS,
  FREE_DIRECTORY_PLAN,
  type DirectoryPlan,
} from "~/config/directory-service";
import { db } from "~/server/db";
import { SITE_CONFIG } from "~/server/directory/sites";
import type {
  DirectoryOfferPlan,
  DirectoryOfferRow,
  DirectoryOfferTrigger,
} from "~/server/email-templates";

/**
 * Emails that offer the paid directory service, at the moments it is most
 * useful: a day after someone's launch goes live, a day after their free
 * directories finish, and once (sent by an admin) to makers who launched
 * before. Nobody gets more than OFFER_LIMIT of them, never two within
 * OFFER_GAP_DAYS, and none once they have paid for directories (or bought
 * the bundle, which includes them). They can be turned off like any other
 * optional email (the "offers" setting).
 */

const DAY = 24 * 60 * 60 * 1000;
export const OFFER_LIMIT = 2;
export const OFFER_GAP_DAYS = 14;
/** The automatic offers go out a day after their moment, for two days. */
const AFTER = 1 * DAY;
const UNTIL = 3 * DAY;

export const OFFER_KIND = "directory_offer";
export type DirectoryOfferPayload = {
  trigger: DirectoryOfferTrigger;
  /** The free order, for "free_done". */
  orderId?: string;
};

/**
 * Directories our agent has submitted to for real orders, for the example
 * board (directory-offers.test checks they are in the list).
 */
export const EXAMPLE_DIRECTORIES = [
  ["tinylaunch.com", true],
  ["manytools.com", true],
  ["toolsforhumans.ai", false],
  ["infrabase.ai", false],
  ["nextool.ai", false],
] as const;

const LISTED = ["submitted", "live"];
const SITE_NAMES = new Map(SITE_CONFIG.map((site) => [site.domain, site.name]));

type Client = Prisma.TransactionClient | typeof db;

/** True once someone has paid for directories in any way. */
async function isCustomer(userId: string, client: Client = db) {
  const [order, bundle] = await Promise.all([
    client.directoryOrder.findFirst({
      where: {
        userId,
        priceCents: { gt: 0 },
        status: { not: "pending_payment" },
      },
      select: { id: true },
    }),
    client.productLaunch.findFirst({
      where: {
        userId,
        plan: "Bundle",
        OR: [{ published: true }, { paymentId: { not: null } }],
      },
      select: { id: true },
    }),
  ]);
  return Boolean(order ?? bundle);
}

/** Why someone can't be sent another offer now, or null if they can. */
export async function offerBlocker(userId: string, now = Date.now()) {
  if (await isCustomer(userId)) return "customer";
  const preference = await db.emailPreference.findUnique({
    where: { userId },
    select: { offers: true },
  });
  if (preference && !preference.offers) return "opted_out";
  const earlier = await db.emailNotification.findMany({
    where: { userId, kind: OFFER_KIND, status: { not: "skipped" } },
    select: { createdAt: true },
  });
  if (earlier.length >= OFFER_LIMIT) return "limit";
  if (
    earlier.some((row) => row.createdAt.getTime() > now - OFFER_GAP_DAYS * DAY)
  )
    return "too_soon";
  return null;
}

async function queueOffer(
  userId: string,
  dedupeKey: string,
  payload: DirectoryOfferPayload,
  productId: string | null,
  now: number,
) {
  if (await offerBlocker(userId, now)) return false;
  try {
    await db.emailNotification.create({
      data: {
        userId,
        productId,
        kind: OFFER_KIND,
        dedupeKey,
        payload,
      },
    });
    return true;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return false;
    throw error;
  }
}

/**
 * The daily part: offers for launches that went live a day ago and free
 * orders that finished a day ago. A day later, so the offer never lands next
 * to the launch or "finished" email. Returns how many were queued.
 */
export async function queueDirectoryOffers(now = Date.now()) {
  let queued = 0;
  const live = await db.catalogListing.findMany({
    where: {
      kind: "product",
      launchedAt: { gte: new Date(now - UNTIL), lte: new Date(now - AFTER) },
    },
    select: { slug: true },
  });
  const launches = await db.productLaunch.findMany({
    where: {
      id: { in: live.map((listing) => listing.slug) },
      published: true,
      refundId: null,
      supersededAt: null,
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, userId: true },
  });
  for (const launch of launches)
    if (
      await queueOffer(
        launch.userId,
        `${OFFER_KIND}:launch:${launch.userId}`,
        { trigger: "launch" },
        launch.id,
        now,
      )
    )
      queued++;
  const finished = await db.directoryOrder.findMany({
    where: {
      priceCents: 0,
      status: "paid",
      completedAt: {
        gte: new Date(now - UNTIL),
        lte: new Date(now - AFTER),
      },
    },
    orderBy: { completedAt: "asc" },
    select: { id: true, userId: true },
  });
  for (const order of finished)
    if (
      await queueOffer(
        order.userId,
        `${OFFER_KIND}:free_done:${order.userId}`,
        { trigger: "free_done", orderId: order.id },
        null,
        now,
      )
    )
      queued++;
  return queued;
}

/**
 * Makers with a live launch who have never had an offer and haven't paid
 * for directories: the audience of the one-time email. One launch each, the
 * newest.
 */
export async function existingMakerAudience(now = Date.now()) {
  const live = await db.catalogListing.findMany({
    where: { kind: "product", launchedAt: { lte: new Date(now - AFTER) } },
    select: { slug: true },
  });
  const launches = await db.productLaunch.findMany({
    where: {
      id: { in: live.map((listing) => listing.slug) },
      published: true,
      refundId: null,
      supersededAt: null,
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, userId: true },
  });
  const offered = new Set(
    (
      await db.emailNotification.findMany({
        where: { kind: OFFER_KIND, userId: { not: null } },
        select: { userId: true },
      })
    ).map((row) => row.userId!),
  );
  const audience: { userId: string; productId: string }[] = [];
  const seen = new Set<string>();
  for (const launch of launches) {
    if (seen.has(launch.userId) || offered.has(launch.userId)) continue;
    seen.add(launch.userId);
    if (await offerBlocker(launch.userId, now)) continue;
    audience.push({ userId: launch.userId, productId: launch.id });
  }
  return audience;
}

/** Queues the one-time offer to existing makers. Returns how many. */
export async function queueExistingMakerOffers(now = Date.now()) {
  let queued = 0;
  for (const maker of await existingMakerAudience(now))
    if (
      await queueOffer(
        maker.userId,
        `${OFFER_KIND}:existing:${maker.userId}`,
        { trigger: "existing" },
        maker.productId,
        now,
      )
    )
      queued++;
  return queued;
}

/** Real results of recent finished paid orders, for the email. */
export async function offerProof() {
  const orders = await db.directoryOrder.findMany({
    where: {
      priceCents: { gt: 0 },
      status: "paid",
      completedAt: { not: null },
      paidAt: { not: null },
    },
    orderBy: { completedAt: "desc" },
    take: 3,
    select: {
      directoryLimit: true,
      paidAt: true,
      completedAt: true,
      _count: { select: { tasks: { where: { status: { in: LISTED } } } } },
    },
  });
  const proof = orders
    .filter((order) => order._count.tasks > 0)
    .map(
      (order) =>
        `${order._count.tasks.toLocaleString("en-US")} of ${order.directoryLimit.toLocaleString("en-US")} directories submitted`,
    );
  const total = await db.directoryTask.count({
    where: { status: { in: LISTED } },
  });
  if (total >= 100)
    proof.push(
      `${total.toLocaleString("en-US")} listings submitted for makers so far`,
    );
  const hours = orders
    .map(
      (order) =>
        (order.completedAt!.getTime() - order.paidAt!.getTime()) / 36e5,
    )
    .sort((a, b) => a - b);
  const median = hours.length
    ? hours.length % 2
      ? hours[(hours.length - 1) / 2]!
      : (hours[hours.length / 2 - 1]! + hours[hours.length / 2]!) / 2
    : null;
  const days = median === null ? null : Math.max(1, Math.round(median / 24));
  const timing =
    days === null
      ? "Most orders finish within a week."
      : `Recent orders finished in about ${days} day${days === 1 ? "" : "s"}.`;
  return { proof, timing };
}

const PLAN_DETAIL: Record<DirectoryPlan, string> = {
  starter:
    "Startup, SaaS and AI directories. Sign-ups and email confirmations done for you",
  growth: `Everything in ${DIRECTORY_PLANS.starter.directoryCount}, plus ${DIRECTORY_PLANS.growth.directoryCount - DIRECTORY_PLANS.starter.directoryCount} more directories`,
};

/**
 * The plans in the email. Someone with a free order upgrades it from its
 * dashboard (paid directories are added on top); everyone else orders for
 * their website, with the plan already picked.
 */
export function offerPlans({
  website,
  upgradeOrderId,
}: {
  website: string | null;
  upgradeOrderId: string | null;
}) {
  const orderUrl = (plan: DirectoryPlan) =>
    upgradeOrderId
      ? absoluteUrl(`/dashboard/directories/${upgradeOrderId}`)
      : absoluteUrl(
          `/directories?${new URLSearchParams({
            submit: "1",
            plan,
            ...(website ? { url: website } : {}),
          }).toString()}`,
        );
  const plans: DirectoryOfferPlan[] = [];
  if (!upgradeOrderId)
    plans.push({
      name: FREE_DIRECTORY_PLAN.name,
      detail: "Open forms only, a free way to try it",
      price: "Free",
      url: absoluteUrl("/free-directories"),
    });
  for (const id of DIRECTORY_PLAN_IDS)
    plans.push({
      name: DIRECTORY_PLANS[id].name,
      detail: PLAN_DETAIL[id],
      price: `$${DIRECTORY_PLANS[id].price}`,
      url: orderUrl(id),
      recommended: id === "growth",
    });
  return {
    plans,
    plansUrl: upgradeOrderId
      ? absoluteUrl(`/dashboard/directories/${upgradeOrderId}`)
      : absoluteUrl("/directories#plans"),
    listUrl: absoluteUrl("/directories#all-directories"),
  };
}

export function exampleBoard(): DirectoryOfferRow[] {
  return EXAMPLE_DIRECTORIES.map(([domain, live]) => ({
    name: SITE_NAMES.get(domain) ?? domain,
    live,
  }));
}

/**
 * Everything the offer email shows, worked out when it is sent, or why it
 * shouldn't be sent any more.
 */
export async function offerContent(
  userId: string,
  payload: DirectoryOfferPayload,
  productId: string | null,
) {
  if (await isCustomer(userId)) return "already_customer" as const;
  const free = await db.directoryOrder.findFirst({
    where: { userId, priceCents: 0, status: "paid" },
    orderBy: { createdAt: "desc" },
    select: { id: true, siteKey: true, name: true },
  });
  let productName: string;
  let website: string | null = null;
  let upgradeOrderId: string | null = null;
  let listed = 0;
  let live = 0;
  let board: { own: boolean; rows: DirectoryOfferRow[] } = {
    own: false,
    rows: exampleBoard(),
  };
  if (payload.trigger === "free_done") {
    const order = await db.directoryOrder.findUnique({
      where: { id: payload.orderId ?? "" },
      select: {
        id: true,
        userId: true,
        name: true,
        priceCents: true,
        tasks: {
          where: { status: { in: LISTED } },
          select: { siteDomain: true, status: true },
        },
      },
    });
    if (!order || order.userId !== userId) return "order_deleted" as const;
    if (order.priceCents > 0) return "already_customer" as const;
    productName = order.name;
    upgradeOrderId = order.id;
    listed = order.tasks.length;
    live = order.tasks.filter((task) => task.status === "live").length;
    if (!listed) return "nothing_listed" as const;
    board = {
      own: true,
      rows: [...order.tasks]
        .sort(
          (a, b) => Number(b.status === "live") - Number(a.status === "live"),
        )
        .slice(0, 5)
        .map((task) => ({
          name: SITE_NAMES.get(task.siteDomain) ?? task.siteDomain,
          live: task.status === "live",
        })),
    };
  } else {
    const launch = productId
      ? await db.productLaunch.findUnique({
          where: { id: productId },
          select: { name: true, website: true, siteKey: true, published: true },
        })
      : null;
    if (!launch?.published) return "product_deleted" as const;
    productName = launch.name;
    website = launch.website;
    // Their free order is for this website: they upgrade it instead.
    if (free && free.siteKey === launch.siteKey) upgradeOrderId = free.id;
  }
  const { proof, timing } = await offerProof();
  const { plans, plansUrl, listUrl } = offerPlans({ website, upgradeOrderId });
  // Someone who already had the free gift (for another site) can't get it again.
  const shownPlans =
    free && !upgradeOrderId
      ? plans.filter((plan) => plan.price !== "Free")
      : plans;
  return {
    trigger: payload.trigger,
    productName,
    listed,
    live,
    board,
    proof,
    timing,
    plans: shownPlans,
    plansUrl,
    listUrl,
  };
}

/**
 * The offer as it would go out now, with a made-up product and today's real
 * numbers, for the admin preview. Its links point at the live pages; the
 * unsubscribe link goes nowhere.
 */
export async function previewOffer(trigger: DirectoryOfferTrigger) {
  const { directoryOfferEmail } = await import("~/server/email-templates");
  const free = trigger === "free_done";
  const { proof, timing } = await offerProof();
  const { plans, plansUrl, listUrl } = offerPlans({
    website: "https://example.com",
    upgradeOrderId: free ? "example-order" : null,
  });
  return directoryOfferEmail({
    links: {
      siteUrl: absoluteUrl("/"),
      logoUrl: absoluteUrl("/email/logo.png"),
      settingsUrl: absoluteUrl("/dashboard/settings#email-settings"),
      unsubscribeUrl: "#",
      unsubscribeLabel: "directory offers",
      reason: free
        ? "you used GetLaunched’s free directory submissions for Acme"
        : "you launched Acme on GetLaunched",
    },
    trigger,
    productName: "Acme",
    listed: free ? 18 : 0,
    live: free ? 2 : 0,
    board: { own: free, rows: exampleBoard() },
    proof,
    timing,
    plans,
    plansUrl,
    listUrl,
  });
}

/** How the offer emails went, for the admin. */
export async function offerCounts() {
  const groups = await db.emailNotification.groupBy({
    by: ["status"],
    where: { kind: OFFER_KIND },
    _count: { _all: true },
  });
  const count = (...statuses: string[]) =>
    groups
      .filter((group) => statuses.includes(group.status))
      .reduce((sum, group) => sum + group._count._all, 0);
  return {
    sent: count("sent"),
    pending: count("pending", "sending", "failed"),
    skipped: count("skipped"),
  };
}
