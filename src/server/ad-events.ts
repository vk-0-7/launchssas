import { z } from "zod";
import { db } from "./db";
import { dodo } from "./dodo";
import { trackServerEvent } from "./analytics";
import { refreshActiveAds } from "./ads-cache";

export async function handleAdEvent(event: unknown) {
  const parsed = z
    .object({
      type: z.string(),
      data: z
        .object({
          payment_id: z.string().optional(),
          subscription_id: z.string().nullable().optional(),
        })
        .passthrough(),
    })
    .safeParse(event);
  if (!parsed.success) return;
  const { type, data } = parsed.data;
  if (type !== "payment.succeeded" && !type.startsWith("subscription.")) return;
  const client = dodo();
  const payment =
    type === "payment.succeeded" && data.payment_id
      ? await client.payments.retrieve(data.payment_id)
      : null;
  if (payment && payment.status !== "succeeded") return;
  const subscriptionId = payment?.subscription_id ?? data.subscription_id;
  if (!subscriptionId) return;
  const subscription = await client.subscriptions.retrieve(subscriptionId);
  const adId = subscription.metadata.ad_id;
  if (typeof adId !== "string") return;
  const booking = await db.adBooking.findUnique({ where: { id: adId } });
  if (
    !booking ||
    subscription.metadata.user_id !== booking.userId ||
    subscription.product_id !== booking.planIdentifier ||
    (booking.subscriptionId && booking.subscriptionId !== subscriptionId)
  )
    return;
  if (!booking.checkoutId) throw new Error("Ad checkout is not saved yet.");
  if (
    payment?.checkout_session_id &&
    payment.checkout_session_id !== booking.checkoutId
  )
    return;
  const period = payment?.service_periods.find(
    (item) => item.subscription_id === subscriptionId,
  );
  const paidUntil = period ? new Date(period.ends_at) : null;
  const extendsPaidWeek =
    !!paidUntil &&
    Number.isFinite(paidUntil.getTime()) &&
    (!booking.paidUntil || paidUntil > booking.paidUntil);
  await db.adBooking.update({
    where: { id: booking.id },
    data: {
      subscriptionId,
      status: subscription.status,
      ...(extendsPaidWeek ? { paidUntil } : {}),
    },
  });
  refreshActiveAds();
  // A paid week that moves paidUntil forward is counted once, even when the
  // webhook is delivered again.
  if (payment && extendsPaidWeek)
    await trackServerEvent(booking.paidUntil ? "Ad renewed" : "Purchase: ad", {
      amount: payment.total_amount / 100,
    });
}
