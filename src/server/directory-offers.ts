import { Prisma } from "@prisma/client";
import { absoluteUrl } from "~/config/site";
import { directoryCatalog } from "~/config/directories";
import { db } from "~/server/db";
import type {
  DirectoryOfferRow,
  DirectoryOfferTrigger,
} from "~/server/email-templates";

/**
 * Emails that show makers directories worth listing on, with a button to the
 * full list: a day after someone's launch goes live, a day after their free
 * directories finish, and once to makers who launched before. All sent by the
 * daily job. Nobody gets more than OFFER_LIMIT of them, never two within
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
/** Existing makers emailed per daily run, so the job ends in time. */
const EXISTING_PER_RUN = 100;

export const OFFER_KIND = "directory_offer";
export type DirectoryOfferPayload = {
  trigger: DirectoryOfferTrigger;
  /** The free order, for "free_done". */
  orderId?: string;
};

/** The directories in the email, by slug in the directory catalog. */
export const FEATURED_DIRECTORIES = [
  "producthunt-com",
  "g2-com",
  "crunchbase-com",
  "fazier-com",
  "saashub-com",
  "alternativeto-net",
  "indiehackers-com",
  "peerpush-com",
] as const;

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
 * for directories: the audience of the one-time email, at most `limit` of
 * them. One launch each, the newest.
 */
export async function existingMakerAudience(
  now = Date.now(),
  limit = EXISTING_PER_RUN,
) {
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
    if (audience.length >= limit) break;
    if (seen.has(launch.userId) || offered.has(launch.userId)) continue;
    seen.add(launch.userId);
    if (await offerBlocker(launch.userId, now)) continue;
    audience.push({ userId: launch.userId, productId: launch.id });
  }
  return audience;
}

/**
 * The other daily part: the one-time email to existing makers, a batch a day
 * until everyone has had it. Returns how many were queued.
 */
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

export function featuredDirectories(): DirectoryOfferRow[] {
  return FEATURED_DIRECTORIES.flatMap((slug) => {
    const row = directoryCatalog.find((item) => item.slug === slug);
    return row
      ? [
          {
            name: row.name,
            category: row.category,
            rating: row.score,
            logoUrl: absoluteUrl(row.icon),
          },
        ]
      : [];
  });
}

const listUrl = () => absoluteUrl("/directories#all-directories");

/** What the email shows, or why it shouldn't be sent any more. */
export async function offerContent(
  userId: string,
  payload: DirectoryOfferPayload,
  productId: string | null,
) {
  if (await isCustomer(userId)) return "already_customer" as const;
  let productName: string;
  if (payload.trigger === "free_done") {
    const order = await db.directoryOrder.findUnique({
      where: { id: payload.orderId ?? "" },
      select: { userId: true, name: true },
    });
    if (order?.userId !== userId) return "order_deleted" as const;
    productName = order.name;
  } else {
    const launch = productId
      ? await db.productLaunch.findUnique({
          where: { id: productId },
          select: { name: true, published: true },
        })
      : null;
    if (!launch?.published) return "product_deleted" as const;
    productName = launch.name;
  }
  return {
    trigger: payload.trigger,
    productName,
    directories: featuredDirectories(),
    listUrl: listUrl(),
  };
}

/**
 * The email as it would go out now, with a made-up product, for the admin
 * preview. The unsubscribe link goes nowhere.
 */
export async function previewOffer(trigger: DirectoryOfferTrigger) {
  const { directoryOfferEmail } = await import("~/server/email-templates");
  return directoryOfferEmail({
    links: {
      siteUrl: absoluteUrl("/"),
      logoUrl: absoluteUrl("/email/logo.png"),
      settingsUrl: absoluteUrl("/dashboard/settings#email-settings"),
      unsubscribeUrl: "#",
      unsubscribeLabel: "directory emails",
      reason:
        trigger === "free_done"
          ? "you added Acme to directories with GetLaunched"
          : "you launched Acme on GetLaunched",
    },
    trigger,
    productName: "Acme",
    directories: featuredDirectories(),
    listUrl: listUrl(),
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
