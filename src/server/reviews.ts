import { z } from "zod";
import { isLaunchMaker, madeBy } from "~/server/co-makers";
import { refreshCatalog } from "~/server/catalog-refresh";
import { db } from "~/server/db";
import { allow } from "~/server/rate-limit";
import { isUpcoming } from "~/server/schedule";

const DAY_MS = 86_400_000;
/** Reviews (new or edited) one person can post in a day. */
export const REVIEWS_PER_DAY = 10;

export const reviewInput = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().min(20).max(1000),
});
export type ReviewInput = z.infer<typeof reviewInput>;
export const replyInput = z.string().trim().max(600);

export type ReviewResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not_found" | "not_open" | "own_launch" | "rate_limited";
    };

/**
 * Adds or updates this person's review of a live launch. The maker can't
 * review their own launch. Editing a review keeps the maker's answer.
 */
export async function saveReview(
  productId: string,
  userId: string,
  input: ReviewInput,
): Promise<ReviewResult> {
  const product = await db.productLaunch.findFirst({
    where: { id: productId, published: true },
    select: { userId: true },
  });
  if (!product) return { ok: false, reason: "not_found" };
  if (await isLaunchMaker(productId, userId))
    return { ok: false, reason: "own_launch" };
  if (await isUpcoming(productId)) return { ok: false, reason: "not_open" };
  if (!(await allow(`review:${userId}`, REVIEWS_PER_DAY, DAY_MS)))
    return { ok: false, reason: "rate_limited" };
  await db.$transaction(async (tx) => {
    await tx.productReview.upsert({
      where: { productId_userId: { productId, userId } },
      create: { productId, userId, ...input },
      update: { ...input, editedAt: new Date() },
    });
    // Tell the maker once per reviewer, not on every edit.
    await tx.notification.createMany({
      data: [
        {
          userId: product.userId,
          actorId: userId,
          productId,
          type: "review",
          dedupeKey: `review:${productId}:${userId}`,
        },
      ],
      skipDuplicates: true,
    });
  });
  refreshCatalog();
  return { ok: true };
}

/** The author or an admin deletes a review. */
export async function deleteReview(
  productId: string,
  reviewId: string,
  userId: string,
  { asAdmin = false } = {},
) {
  const { count } = await db.productReview.deleteMany({
    where: { id: reviewId, productId, ...(asAdmin ? {} : { userId }) },
  });
  if (count) refreshCatalog();
  return count > 0;
}

/** The maker answers a review ("" removes the answer). */
export async function replyToReview(
  productId: string,
  reviewId: string,
  makerId: string,
  reply: string,
) {
  const { count } = await db.productReview.updateMany({
    where: { id: reviewId, productId, product: madeBy(makerId) },
    data: reply
      ? { makerReply: reply, repliedAt: new Date() }
      : { makerReply: null, repliedAt: null },
  });
  if (count) refreshCatalog();
  return count > 0;
}

/** A launch's reviews, newest first, with the average and the 1–5 counts. */
export async function productReviews(productId: string) {
  const reviews = await db.productReview.findMany({
    where: { productId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      rating: true,
      body: true,
      makerReply: true,
      repliedAt: true,
      createdAt: true,
      editedAt: true,
      user: { select: { id: true, name: true, image: true } },
    },
  });
  const groups = await db.productReview.groupBy({
    by: ["rating"],
    where: { productId },
    _count: { _all: true },
  });
  const counts = [1, 2, 3, 4, 5].map(
    (rating) => groups.find((g) => g.rating === rating)?._count._all ?? 0,
  );
  const count = counts.reduce((sum, n) => sum + n, 0);
  const total = counts.reduce((sum, n, i) => sum + n * (i + 1), 0);
  return {
    reviews,
    count,
    average: count ? Math.round((total / count) * 10) / 10 : 0,
    counts,
  };
}
