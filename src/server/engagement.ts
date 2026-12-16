import { z } from "zod";
import { db } from "~/server/db";

export const COMMENT_MAX_LENGTH = 1000;
export const commentBody = z.string().trim().min(1).max(COMMENT_MAX_LENGTH);

const MINUTE = 60 * 1000;
/** [window, max comments per user in that window] */
const COMMENT_LIMITS = [
  [10 * MINUTE, 5],
  [24 * 60 * MINUTE, 50],
] as const;

/**
 * Adds or removes one user's upvote. The catalog listing's score is the vote
 * count; it only moves when a vote row is actually inserted or deleted, so
 * repeated or concurrent requests can't double count.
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
      select: { id: true },
    });
    if (!product) return null;
    const { count } = voted
      ? await tx.productVote.createMany({
          data: [{ productId, userId }],
          skipDuplicates: true,
        })
      : await tx.productVote.deleteMany({ where: { productId, userId } });
    if (count)
      await tx.catalogListing.updateMany({
        where: { slug: productId },
        data: { score: voted ? { increment: count } : { decrement: count } },
      });
    const listing = await tx.catalogListing.findUnique({
      where: { slug: productId },
      select: { score: true },
    });
    return { voted, score: listing?.score ?? 0 };
  });
}

export type CommentResult =
  | { ok: true; comment: { id: string; body: string; createdAt: Date } }
  | { ok: false; reason: "not_found" | "rate_limited" };

export async function addComment(
  productId: string,
  userId: string,
  body: string,
): Promise<CommentResult> {
  const now = Date.now();
  for (const [window, max] of COMMENT_LIMITS) {
    const recent = await db.productComment.count({
      where: { userId, createdAt: { gte: new Date(now - window) } },
    });
    if (recent >= max) return { ok: false, reason: "rate_limited" };
  }
  return db.$transaction(async (tx) => {
    const product = await tx.productLaunch.findFirst({
      where: { id: productId, published: true },
      select: { id: true },
    });
    if (!product) return { ok: false, reason: "not_found" } as const;
    const comment = await tx.productComment.create({
      data: { productId, userId, body },
      select: { id: true, body: true, createdAt: true },
    });
    await tx.catalogListing.updateMany({
      where: { slug: productId },
      data: { comments: { increment: 1 } },
    });
    return { ok: true, comment } as const;
  });
}

/** The comment's author or the product's maker can delete a comment. */
export async function deleteComment(
  productId: string,
  commentId: string,
  userId: string,
) {
  return db.$transaction(async (tx) => {
    const comment = await tx.productComment.findFirst({
      where: { id: commentId, productId },
      select: { userId: true, product: { select: { userId: true } } },
    });
    if (!comment) return "not_found" as const;
    if (comment.userId !== userId && comment.product.userId !== userId)
      return "forbidden" as const;
    const { count } = await tx.productComment.deleteMany({
      where: { id: commentId },
    });
    if (count)
      await tx.catalogListing.updateMany({
        where: { slug: productId },
        data: { comments: { decrement: count } },
      });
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
