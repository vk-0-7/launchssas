import { z } from "zod";
import { displayName } from "~/lib/display-name";
import { refreshCatalog } from "~/server/catalog-refresh";
import { db } from "~/server/db";
import { allow } from "~/server/rate-limit";

/** Co-makers one launch can have, besides its owner. */
export const MAX_CO_MAKERS = 5;
/** Invites one owner can send in a day. */
export const INVITES_PER_DAY = 20;
const DAY_MS = 86_400_000;

export const inviteInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export type CoMakerPayload = { productName: string; inviterName: string };

export type InviteResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not_found" | "self" | "full" | "exists" | "rate_limited";
    };

/**
 * The owner asks someone to join a launch as a co-maker. The person gets an
 * email, and a notification if they already have an account, and shows as a
 * maker once they accept.
 */
export async function inviteCoMaker(
  ownerId: string,
  productId: string,
  email: string,
): Promise<InviteResult> {
  const product = await db.productLaunch.findFirst({
    where: { id: productId, userId: ownerId, issue: null },
    select: { name: true, _count: { select: { coMakers: true } } },
  });
  if (!product) return { ok: false, reason: "not_found" };
  const owner = await db.user.findUniqueOrThrow({
    where: { id: ownerId },
    select: { email: true, name: true },
  });
  if (owner.email.toLowerCase() === email) return { ok: false, reason: "self" };
  if (product._count.coMakers >= MAX_CO_MAKERS)
    return { ok: false, reason: "full" };
  if (!(await allow(`co-maker:${ownerId}`, INVITES_PER_DAY, DAY_MS)))
    return { ok: false, reason: "rate_limited" };
  const invitee = await db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  const payload: CoMakerPayload = {
    productName: product.name,
    inviterName: displayName(owner.name, "A maker"),
  };
  const created = await db.$transaction(async (tx) => {
    const { count } = await tx.productCoMaker.createMany({
      data: [{ productId, email }],
      skipDuplicates: true,
    });
    if (!count) return false;
    await tx.emailNotification.createMany({
      data: [
        {
          toEmail: email,
          productId,
          kind: "co_maker_invite",
          dedupeKey: `co_maker:${productId}:${email}`,
          payload,
        },
      ],
      skipDuplicates: true,
    });
    if (invitee)
      await tx.notification.createMany({
        data: [
          {
            userId: invitee.id,
            actorId: ownerId,
            productId,
            type: "invite",
            dedupeKey: `invite:${productId}:${invitee.id}`,
          },
        ],
        skipDuplicates: true,
      });
    return true;
  });
  return created ? { ok: true } : { ok: false, reason: "exists" };
}

/** The owner takes an invite back, or removes a co-maker. */
export async function removeCoMaker(
  ownerId: string,
  productId: string,
  coMakerId: string,
) {
  const row = await db.productCoMaker.findFirst({
    where: { id: coMakerId, productId, product: { userId: ownerId } },
    select: { id: true, email: true },
  });
  if (!row) return false;
  await dropInvite(row.id, productId, row.email);
  return true;
}

/** Deletes an invite and the notification that announced it. */
async function dropInvite(id: string, productId: string, email: string) {
  await db.$transaction([
    db.productCoMaker.deleteMany({ where: { id } }),
    db.notification.deleteMany({
      where: {
        productId,
        type: "invite",
        user: { email: { equals: email, mode: "insensitive" } },
      },
    }),
  ]);
  refreshCatalog();
}

/** Invites waiting for this person's answer, and launches they joined. */
export async function myInvites(user: { id: string; email: string }) {
  const invites = await db.productCoMaker.findMany({
    where: {
      OR: [
        { email: user.email.toLowerCase(), acceptedAt: null },
        { userId: user.id },
      ],
    },
    orderBy: { invitedAt: "desc" },
    select: {
      id: true,
      invitedAt: true,
      acceptedAt: true,
      product: {
        select: {
          id: true,
          name: true,
          tagline: true,
          logo: true,
          userId: true,
        },
      },
    },
  });
  const owners = await db.user.findMany({
    where: { id: { in: invites.map((invite) => invite.product.userId) } },
    select: { id: true, name: true },
  });
  const names = new Map(owners.map((owner) => [owner.id, owner.name]));
  return invites.map((invite) => ({
    ...invite,
    ownerName: names.get(invite.product.userId) ?? null,
  }));
}

/**
 * Accepts or declines an invite sent to the signed-in person's email, or
 * leaves a launch they already joined.
 */
export async function answerInvite(
  user: { id: string; email: string },
  coMakerId: string,
  accept: boolean,
) {
  if (!accept) {
    const row = await db.productCoMaker.findFirst({
      where: {
        id: coMakerId,
        OR: [{ email: user.email.toLowerCase() }, { userId: user.id }],
      },
      select: { id: true, productId: true, email: true },
    });
    if (!row) return false;
    await dropInvite(row.id, row.productId, row.email);
    return true;
  }
  const { count } = await db.productCoMaker.updateMany({
    where: {
      id: coMakerId,
      email: user.email.toLowerCase(),
      acceptedAt: null,
      product: { userId: { not: user.id } },
    },
    data: { userId: user.id, acceptedAt: new Date() },
  });
  if (count) refreshCatalog();
  return count > 0;
}

/** A launch's invites, for its owner. */
export async function coMakerInvites(productId: string) {
  return db.productCoMaker.findMany({
    where: { productId },
    orderBy: { invitedAt: "asc" },
    select: {
      id: true,
      email: true,
      acceptedAt: true,
      user: { select: { name: true } },
    },
  });
}

/** People who accepted, shown as makers next to the owner. */
export async function coMakers(productId: string) {
  const rows = await db.productCoMaker.findMany({
    where: { productId, acceptedAt: { not: null }, userId: { not: null } },
    orderBy: { acceptedAt: "asc" },
    select: { user: { select: { id: true, name: true, image: true } } },
  });
  return rows.flatMap((row) => (row.user ? [row.user] : []));
}

/** Prisma filter: launches `userId` made, as owner or accepted co-maker. */
export function madeBy(userId: string) {
  return {
    OR: [
      { userId },
      { coMakers: { some: { userId, acceptedAt: { not: null } } } },
    ],
  };
}

/** Whether `userId` made this launch: its owner or an accepted co-maker. */
export async function isLaunchMaker(productId: string, userId: string) {
  const found = await db.productLaunch.findFirst({
    where: { id: productId, ...madeBy(userId) },
    select: { id: true },
  });
  return !!found;
}
