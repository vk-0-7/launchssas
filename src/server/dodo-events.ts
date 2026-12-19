import { z } from "zod";
import { dodo } from "./dodo";
import { db } from "./db";
import { isUniqueViolation, publish } from "./publish";
import { handleAdEvent } from "./ad-events";
import { DIRECTORY_PLAN_IDS } from "~/config/directory-service";
import { markOrderPaid, upgradeFreeOrder } from "./directory/orders";
import { trackServerEvent } from "./analytics";

const dollars = (cents: number) => Math.round(cents) / 100;

export async function handleDodoEvent(event: unknown, eventId: string) {
  const parsed = z
    .object({
      type: z.string(),
      data: z
        .object({
          payment_id: z.string().optional(),
          metadata: z.record(z.string(), z.string()).optional(),
        })
        .passthrough(),
    })
    .safeParse(event);
  if (!parsed.success) return;
  if (
    parsed.data.type === "payment.succeeded" &&
    parsed.data.data.metadata?.launch_id &&
    parsed.data.data.payment_id
  ) {
    const payment = await dodo().payments.retrieve(parsed.data.data.payment_id);
    if (
      payment.status !== "succeeded" ||
      payment.subscription_id ||
      !payment.checkout_session_id
    )
      return;
    if (typeof payment.metadata.launch_id !== "string") return;
    const launch = await db.productLaunch.findUnique({
      where: { id: payment.metadata.launch_id },
      select: {
        id: true,
        userId: true,
        plan: true,
        siteKey: true,
        checkoutId: true,
        published: true,
        issue: true,
      },
    });
    if (!launch || payment.metadata.user_id !== launch.userId) return;
    if (!launch.checkoutId)
      throw new Error("Launch checkout is not saved yet.");
    if (launch.checkoutId !== payment.checkout_session_id) return;
    if (launch.issue === "duplicate_after_payment") return;
    if (!launch.published) {
      try {
        await publish(launch.id, eventId, payment.payment_id);
        await trackServerEvent("Purchase: launch", {
          plan: launch.plan,
          amount: dollars(payment.total_amount),
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        await flagDuplicate(launch.id, launch.siteKey, payment.payment_id);
        return;
      }
    }
    // Premium + directories: the order shares the launch's checkout. Runs on
    // redeliveries too, in case an earlier one published but stopped here;
    // markOrderPaid does nothing for an order that is already paid.
    if (launch.plan === "Bundle") {
      const order = await db.directoryOrder.findUnique({
        where: { checkoutId: launch.checkoutId },
        select: { id: true },
      });
      if (!order) throw new Error("Bundled directory order not found.");
      await markOrderPaid(order.id, payment.payment_id);
    }
    return;
  }
  if (
    parsed.data.type === "payment.succeeded" &&
    parsed.data.data.metadata?.directory_order_id &&
    parsed.data.data.payment_id
  ) {
    const payment = await dodo().payments.retrieve(parsed.data.data.payment_id);
    if (
      payment.status !== "succeeded" ||
      payment.subscription_id ||
      !payment.checkout_session_id ||
      typeof payment.metadata.directory_order_id !== "string"
    )
      return;
    const order = await db.directoryOrder.findUnique({
      where: { id: payment.metadata.directory_order_id },
      select: {
        id: true,
        userId: true,
        checkoutId: true,
        directoryLimit: true,
      },
    });
    if (!order || payment.metadata.user_id !== order.userId) return;
    if (!order.checkoutId)
      throw new Error("Directory order checkout is not saved yet.");
    if (order.checkoutId !== payment.checkout_session_id) return;
    // Counted once: redelivered webhooks return "already".
    if ((await markOrderPaid(order.id, payment.payment_id)) === "paid")
      await trackServerEvent("Purchase: directories", {
        directories: order.directoryLimit,
        amount: dollars(payment.total_amount),
      });
    return;
  }
  if (
    parsed.data.type === "payment.succeeded" &&
    parsed.data.data.metadata?.directory_upgrade_order_id &&
    parsed.data.data.payment_id
  ) {
    // A free order adding a paid plan. Metadata is read from Dodo's copy of
    // the payment, which only our server could have set.
    const payment = await dodo().payments.retrieve(parsed.data.data.payment_id);
    const orderId = payment.metadata.directory_upgrade_order_id;
    const plan = z
      .enum(DIRECTORY_PLAN_IDS)
      .safeParse(payment.metadata.directory_plan);
    if (
      payment.status !== "succeeded" ||
      payment.subscription_id ||
      typeof orderId !== "string" ||
      !plan.success
    )
      return;
    const order = await db.directoryOrder.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });
    if (!order || payment.metadata.user_id !== order.userId) return;
    if (
      (await upgradeFreeOrder(orderId, plan.data, payment.payment_id)) ===
      "upgraded"
    )
      await trackServerEvent("Purchase: directory upgrade", {
        plan: plan.data,
        amount: dollars(payment.total_amount),
      });
    return;
  }
  await handleAdEvent(event);
}

/**
 * The website was published by another launch while this one was being paid
 * for. Retrying can never succeed, so record the problem for a manual refund
 * and acknowledge the webhook instead of failing it forever.
 */
async function flagDuplicate(id: string, key: string, paymentId: string) {
  const current = await db.productLaunch.findUnique({
    where: { id },
    select: { published: true },
  });
  // A concurrent delivery of the same event already published it.
  if (current?.published) return;
  const live = await db.productLaunch.findFirst({
    where: { siteKey: key, published: true, id: { not: id } },
    select: { id: true },
  });
  if (!live) throw new Error("Launch publication failed.");
  await db.productLaunch.update({
    where: { id },
    data: { issue: "duplicate_after_payment", paymentId },
  });
  console.error(
    `Paid launch ${id} (payment ${paymentId}) can't publish: ${key} is already listed by launch ${live.id}. Refund needed.`,
  );
}
