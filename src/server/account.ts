import { deleteOrderProofs } from "~/server/storage";
import sharp from "sharp";
import type { MakerProfileInput } from "~/lib/maker-profile";
import { db } from "~/server/db";
import { dodo } from "~/server/dodo";
import { refreshCatalog } from "~/server/catalog-refresh";

/** Saves a person's name, photo, bio and links. False: unreadable photo. */
export async function saveProfile(
  userId: string,
  { name, photo, ...fields }: MakerProfileInput,
) {
  let avatar: string | null | undefined = photo;
  if (photo) {
    try {
      const bytes = await sharp(
        Buffer.from(photo.split(",")[1] ?? "", "base64"),
        { limitInputPixels: 1600 * 1600 },
      )
        .resize(256, 256, { fit: "cover" })
        .webp()
        .toBuffer();
      avatar = "data:image/webp;base64," + bytes.toString("base64");
    } catch {
      return false;
    }
  }
  const data = { ...fields, ...(avatar !== undefined && { avatar }) };
  await db.$transaction([
    db.makerProfile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    }),
    db.user.update({
      where: { id: userId },
      data: {
        name,
        // The version makes browsers fetch a replaced photo.
        ...(avatar !== undefined && {
          image: avatar && `/api/makers/${userId}/avatar?v=${Date.now()}`,
        }),
      },
    }),
  ]);
  refreshCatalog();
  return true;
}

const ENDED = ["cancelled", "failed", "expired"];
const HOUR = 60 * 60 * 1000;

/**
 * Why an account can't be deleted right now: money is still moving, or the
 * agent is filling in a form for them this minute.
 */
async function deletionBlock(userId: string) {
  const recent = { gte: new Date(Date.now() - HOUR) };
  const [refundLaunch, refundOrder, launch, order, ad, running] =
    await Promise.all([
      db.productLaunch.count({
        where: {
          userId,
          issue: { in: ["refunding", "duplicate_after_payment"] },
        },
      }),
      db.directoryOrder.count({ where: { userId, issue: { not: null } } }),
      db.productLaunch.count({
        where: {
          userId,
          published: false,
          issue: null,
          checkoutId: { not: null },
          createdAt: recent,
        },
      }),
      db.directoryOrder.count({
        where: {
          userId,
          status: "pending_payment",
          checkoutId: { not: null },
          createdAt: recent,
        },
      }),
      db.adBooking.count({
        where: {
          userId,
          status: "pending",
          checkoutId: { not: null },
          createdAt: recent,
        },
      }),
      db.directoryTask.count({
        where: { status: "running", order: { userId } },
      }),
    ]);
  if (refundLaunch || refundOrder) return "refund_due" as const;
  if (launch || order || ad) return "payment_pending" as const;
  if (running) return "submitting" as const;
  return null;
}

/** Stops the weekly charge. Throws when the payment provider can't confirm. */
async function cancelSubscription(subscriptionId: string) {
  const client = dodo();
  const { status } = await client.subscriptions.retrieve(subscriptionId);
  if (!ENDED.includes(status))
    await client.subscriptions.update(subscriptionId, { status: "cancelled" });
}

/**
 * Deletes a person and everything they made. Ad subscriptions are cancelled
 * first; if that fails nothing is deleted, so nobody is charged for an
 * account that no longer exists.
 */
export async function deleteAccount(
  userId: string,
  cancel: (subscriptionId: string) => Promise<void> = cancelSubscription,
): Promise<
  | "deleted"
  | "refund_due"
  | "payment_pending"
  | "submitting"
  | "ad_cancel_failed"
> {
  const block = await deletionBlock(userId);
  if (block) return block;
  const ads = await db.adBooking.findMany({
    where: {
      userId,
      subscriptionId: { not: null },
      status: { notIn: ENDED },
    },
    select: { id: true, subscriptionId: true },
  });
  for (const ad of ads) {
    try {
      await cancel(ad.subscriptionId!);
    } catch (error) {
      console.error("Couldn’t cancel an ad before account deletion", error);
      return "ad_cancel_failed";
    }
  }
  const orders = await db.directoryOrder.findMany({
    where: { userId },
    select: { id: true },
  });
  await db.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (!user) return;
      const launches = await tx.productLaunch.findMany({
        where: { userId },
        select: { id: true },
      });
      const ids = launches.map((launch) => launch.id);
      await tx.catalogListing.deleteMany({ where: { slug: { in: ids } } });
      refreshCatalog();
      await tx.productLaunch.deleteMany({ where: { userId } });
      // Listings show stored counts, so take this person's votes and comments
      // out of them (replies to a deleted comment go with it).
      await tx.$executeRaw`
        WITH gone AS (
          DELETE FROM "lms_product_vote" WHERE "userId" = ${userId}
          RETURNING "productId"
        )
        UPDATE "lms_catalog_listing" SET "score" = "score" - 1
        FROM gone WHERE "slug" = gone."productId"`;
      const commented = await tx.productComment.findMany({
        where: { userId },
        distinct: ["productId"],
        select: { productId: true },
      });
      await tx.productComment.deleteMany({ where: { userId } });
      for (const { productId } of commented)
        await tx.catalogListing.updateMany({
          where: { slug: productId },
          data: {
            comments: await tx.productComment.count({ where: { productId } }),
          },
        });
      await tx.adBooking.deleteMany({ where: { userId } });
      await tx.directorySubmission.deleteMany({ where: { email: user.email } });
      // Everything else (sessions, lists, reviews, orders) cascades.
      await tx.user.delete({ where: { id: userId } });
    },
    { timeout: 30_000 },
  );
  // Proof screenshots live in R2, outside the database cascade.
  try {
    await deleteOrderProofs(orders.map((order) => order.id));
  } catch (error) {
    console.error("Couldn’t delete proof screenshots from R2", error);
  }
  return "deleted";
}
