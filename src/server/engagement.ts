import { z } from "zod";
import { db } from "~/server/db";
import { isUpcoming } from "~/server/schedule";
import {
  queueCommentEmail,
  queueVoteEmails,
} from "~/server/email-notifications";
import { refreshCatalog } from "~/server/catalog-refresh";

export const COMMENT_MAX_LENGTH = 1000;
export const commentBody = z.string().trim().min(1).max(COMMENT_MAX_LENGTH);
export const commentId = z.string().regex(/^[a-z0-9]{1,40}$/i);

const MINUTE = 60 * 1000;
/** [window, max comments per user in that window], replies included. */
const COMMENT_LIMITS = [
  [10 * MINUTE, 5],
  [24 * 60 * MINUTE, 50],
] as const;

const upvoteKey = (productId: string, actorId: string) =>
  `upvote:${productId}:${actorId}`;

/**
 * Adds or removes one user's upvote. The catalog listing's score is the vote
 * count; it only moves when a vote row is actually inserted or deleted, so
 * repeated or concurrent requests can't double count.
 * The maker is told once per person: voting again after removing a vote
 * doesn't notify twice, and removing a vote withdraws an unread notice.
 * Returns null when the product doesn't exist or isn't public.
 */
export async function setVote(
  productId: string,
  userId: string,
  voted: boolean,
) {
  return db.$transaction(async (tx) => {
    const product = await tx.productLaunch.findFirst({
      where: { id: productId, published: true },
      select: { id: true, userId: true },
    });
    // Upvotes open when the launch's week starts.
    if (!product || (await isUpcoming(productId, tx))) return null;
    const { count } = voted
      ? await tx.productVote.createMany({
          data: [{ productId, userId }],
          skipDuplicates: true,
        })
      : await tx.productVote.deleteMany({ where: { productId, userId } });
    if (count) {
      await tx.catalogListing.updateMany({
        where: { slug: productId },
        data: { score: voted ? { increment: count } : { decrement: count } },
      });
      refreshCatalog();
      if (product.userId !== userId) {
        const dedupeKey = upvoteKey(productId, userId);
        if (voted)
          await tx.notification.createMany({
            data: [
              {
                userId: product.userId,
                actorId: userId,
                productId,
                type: "upvote",
                dedupeKey,
              },
            ],
            skipDuplicates: true,
          });
        else
          await tx.notification.deleteMany({
            where: { dedupeKey, readAt: null },
          });
      }
    }
    const listing = await tx.catalogListing.findUnique({
      where: { slug: productId },
      select: { score: true },
    });
    const score = listing?.score ?? 0;
    if (count && voted)
      await queueVoteEmails(tx, {
        productId,
        makerId: product.userId,
        voterId: userId,
        score,
      });
    return { voted, score };
  });
}

export type CommentResult =
  | {
      ok: true;
      comment: {
        id: string;
        body: string;
        createdAt: Date;
        parentId: string | null;
      };
    }
  | { ok: false; reason: "not_found" | "parent_not_found" | "rate_limited" };

/**
 * Posts a comment, or a reply when `replyTo` is given. Threads are one level
 * deep: a reply to a reply joins the same thread, and the person replied to
 * is still the one notified. The maker hears about every comment by others.
 */
export async function addComment(
  productId: string,
  userId: string,
  body: string,
  replyTo?: string,
): Promise<CommentResult> {
  const now = Date.now();
  for (const [window, max] of COMMENT_LIMITS) {
    const recent = await db.productComment.count({
      where: { userId, createdAt: { gte: new Date(now - window) } },
    });
    if (recent >= max) return { ok: false, reason: "rate_limited" };
  }
  return db.$transaction(async (tx): Promise<CommentResult> => {
    const product = await tx.productLaunch.findFirst({
      where: { id: productId, published: true },
      select: { id: true, userId: true },
    });
    if (!product) return { ok: false, reason: "not_found" };
    const target = replyTo
      ? await tx.productComment.findFirst({
          where: { id: replyTo, productId },
          select: { id: true, parentId: true, userId: true },
        })
      : null;
    if (replyTo && !target) return { ok: false, reason: "parent_not_found" };
    const comment = await tx.productComment.create({
      data: {
        productId,
        userId,
        body,
        parentId: target ? (target.parentId ?? target.id) : null,
      },
      select: { id: true, body: true, createdAt: true, parentId: true },
    });
    await tx.catalogListing.updateMany({
      where: { slug: productId },
      data: { comments: { increment: 1 } },
    });
    refreshCatalog();
    const notices = new Map<string, "reply" | "comment">();
    if (target && target.userId !== userId) notices.set(target.userId, "reply");
    if (product.userId !== userId && !notices.has(product.userId))
      notices.set(product.userId, "comment");
    if (notices.size)
      await tx.notification.createMany({
        data: [...notices].map(([recipient, type]) => ({
          userId: recipient,
          actorId: userId,
          productId,
          commentId: comment.id,
          type,
        })),
      });
    await queueCommentEmail(tx, {
      productId,
      makerId: product.userId,
      actorId: userId,
      commentId: comment.id,
      reply: target?.userId === product.userId,
    });
    return { ok: true, comment };
  });
}

/**
 * The comment's author, the product's maker or an admin can delete a
 * comment. Deleting a comment also deletes its replies and their
 * notifications.
 */
export async function deleteComment(
  productId: string,
  commentId: string,
  userId: string,
  { asAdmin = false }: { asAdmin?: boolean } = {},
) {
  return db.$transaction(async (tx) => {
    const comment = await tx.productComment.findFirst({
      where: { id: commentId, productId },
      select: { userId: true, product: { select: { userId: true } } },
    });
    if (!comment) return "not_found" as const;
    if (
      !asAdmin &&
      comment.userId !== userId &&
      comment.product.userId !== userId
    )
      return "forbidden" as const;
    const { count } = await tx.productComment.deleteMany({
      where: { id: commentId },
    });
    // Recount rather than decrement: two deletes racing on a comment and
    // its reply would otherwise subtract the reply twice.
    if (count)
      await tx.catalogListing.updateMany({
        where: { slug: productId },
        data: {
          comments: await tx.productComment.count({ where: { productId } }),
        },
      });
    if (count) refreshCatalog();
    return "deleted" as const;
  });
}

/** Ids of the given products that this user has upvoted. */
export async function votedProductIds(userId: string, productIds: string[]) {
  if (!productIds.length) return [];
  const votes = await db.productVote.findMany({
    where: { userId, productId: { in: productIds } },
    select: { productId: true },
  });
  return votes.map((vote) => vote.productId);
}

export type PublicNotification = {
  id: string;
  type: "upvote" | "comment" | "reply" | "review" | "launch" | "invite";
  read: boolean;
  createdAt: string;
  actor: string | null;
  product: { id: string; name: string };
  commentId: string | null;
  excerpt: string | null;
};

/** The newest notifications for a user, and how many are unread. */
export async function listNotifications(userId: string, take = 20) {
  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        type: true,
        readAt: true,
        createdAt: true,
        commentId: true,
        actor: { select: { name: true } },
        product: { select: { id: true, name: true } },
        comment: { select: { body: true } },
      },
    }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return {
    unread,
    items: items.map(
      (item): PublicNotification => ({
        id: item.id,
        type: item.type as PublicNotification["type"],
        read: !!item.readAt,
        createdAt: item.createdAt.toISOString(),
        actor: item.actor.name?.trim() ?? null,
        product: item.product,
        commentId: item.commentId,
        excerpt: item.comment ? item.comment.body.slice(0, 140) : null,
      }),
    ),
  };
}

export async function markNotificationsRead(userId: string) {
  const { count } = await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return count;
}
