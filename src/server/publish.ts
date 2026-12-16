import { Prisma } from "@prisma/client";
import { db } from "~/server/db";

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
 * Serializes launch claims for one website until the transaction ends, so two
 * requests can't both pass the duplicate check and then both insert.
 */
export async function lockWebsite(tx: Tx, website: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${website}))`;
}

/**
 * Another launch that blocks this website: one that is published, or another
 * person's checkout started within the reservation window.
 */
export function findBlockingLaunch(tx: Tx, website: string, userId: string) {
  return tx.productLaunch.findFirst({
    where: {
      website,
      OR: [
        { published: true },
        {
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
  const product = await tx.productLaunch.update({
    where: { id },
    data: { published: true, eventId, paymentId },
  });
  const details = product.details as { category: string; pricing: string };
  const existing = await tx.catalogListing.findUnique({
    where: { slug: id },
    select: { launchedAt: true },
  });
  const launchedAt = existing?.launchedAt ?? new Date();
  await tx.catalogListing.upsert({
    where: { slug: id },
    update: { launchedAt },
    create: {
      slug: id,
      launchedAt,
      kind: "product",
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
}

export function publish(id: string, eventId?: string, paymentId?: string) {
  return db.$transaction((tx) => publishWith(tx, id, eventId, paymentId));
}
