import { z } from "zod";
import { dodo } from "./dodo";
import { db } from "./db";
import { publish } from "./publish";
import { handleAdEvent } from "./ad-events";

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
      select: { id: true, userId: true, checkoutId: true, published: true },
    });
    if (!launch || payment.metadata.user_id !== launch.userId) return;
    if (!launch.checkoutId)
      throw new Error("Launch checkout is not saved yet.");
    if (launch.checkoutId !== payment.checkout_session_id) return;
    if (!launch.published) await publish(launch.id, eventId);
    return;
  }
  await handleAdEvent(event);
}
