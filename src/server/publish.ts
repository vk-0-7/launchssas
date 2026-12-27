import { Prisma } from "@prisma/client";
import { readDetails } from "~/lib/launch";
import { db } from "~/server/db";
import { goLiveAt } from "~/server/schedule";
import { refreshCatalog } from "~/server/catalog-refresh";

type Tx = Prisma.TransactionClient;

/** How long an unpaid checkout keeps its website away from other people. */
export const RESERVATION_MS = 60 * 60 * 1000;

export function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/**
 * Serializes launch claims for one site until the transaction ends, so two
 * requests can't both pass the duplicate check and then both insert. Takes
 * the site key (see ~/lib/site-key), so URL variants share one lock.
 */
export async function lockWebsite(tx: Tx, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"site:" + key}))`;
}

/**
 * Another launch that blocks this site (by site key): its live launch (one
 * not since relaunched), or another person's checkout started within the
 * reservation window. A relaunch passes `relaunching` so the launch it
 * replaces doesn't block it.
 */
export function findBlockingLaunch(
  tx: Tx,
  key: string,
  userId: string,
  relaunching?: string,
) {
  return tx.productLaunch.findFirst({
    where: {
      siteKey: key,
      ...(relaunching ? { id: { not: relaunching } } : {}),
      OR: [
        { published: true, supersededAt: null },
        {
          published: false,
          userId: { not: userId },
          issue: null,
          createdAt: { gte: new Date(Date.now() - RESERVATION_MS) },
        },
      ],
    },
    select: { id: true, published: true },
  });
}

export async function publishWith(
  tx: Tx,
  id: string,
  eventId?: string,
  paymentId?: string,
) {
  // A relaunch takes over as the website's live launch, so the one it
  // replaces steps aside first (the unique index allows one live launch).
  const pending = await tx.productLaunch.findUniqueOrThrow({
    where: { id },
    select: { relaunchOfId: true, published: true },
  });
  if (pending.relaunchOfId && !pending.published)
    await tx.productLaunch.updateMany({
      where: { id: pending.relaunchOfId, supersededAt: null },
      data: { supersededAt: new Date() },
    });
  const product = await tx.productLaunch.update({
    where: { id },
    data: { published: true, eventId, paymentId },
  });
  const details = readDetails(product.details);
  const existing = await tx.catalogListing.findUnique({
    where: { slug: id },
    select: { launchedAt: true },
  });
  // A launch booked for a later week waits on the upcoming list until then.
  const launchedAt = existing?.launchedAt ?? goLiveAt(product.scheduledWeek);
  await tx.catalogListing.upsert({
    where: { slug: id },
    update: { launchedAt },
    create: {
      slug: id,
      launchedAt,
      kind: launchedAt.getTime() > Date.now() ? "upcoming-product" : "product",
      name: product.name,
      website: product.website,
      description: product.tagline,
      category: details.category || "Other",
      pricing: details.pricing || null,
      icon: product.logo,
      tone: "orange",
      score: 0,
      featured: product.plan !== "Free",
    },
  });
  refreshCatalog();
  // First publish only (not an admin restore): tell the maker's followers.
  if (!existing) {
    const followers = await tx.makerFollow.findMany({
      where: { makerId: product.userId },
      select: { followerId: true },
    });
    if (followers.length)
      await tx.notification.createMany({
        data: followers.map(({ followerId }) => ({
          userId: followerId,
          actorId: product.userId,
          productId: id,
          type: "launch",
          dedupeKey: `launch:${id}:${followerId}`,
        })),
        skipDuplicates: true,
      });
  }
}

export function publish(id: string, eventId?: string, paymentId?: string) {
  return db.$transaction((tx) => publishWith(tx, id, eventId, paymentId));
}
