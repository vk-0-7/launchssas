import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "~/env";
import { auth } from "~/lib/auth";
import {
  DIRECTORY_PLANS,
  DIRECTORY_PLAN_IDS,
} from "~/config/directory-service";
import { db } from "~/server/db";
import { isFreeGift } from "~/server/directory/orders";
import { createDodoCheckout } from "~/server/dodo";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/** Starts the checkout that adds a paid plan to a free order. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return fail(401, "Sign in to add directories.");
  const { id } = await params;
  const input = z
    .object({ plan: z.enum(DIRECTORY_PLAN_IDS) })
    .safeParse(await request.json().catch(() => null));
  if (!input.success || !/^[a-z0-9]{1,40}$/i.test(id))
    return fail(400, "Choose a plan.");
  const order = await db.directoryOrder.findFirst({
    where: { id, userId: session.user.id },
    select: { status: true, issue: true, priceCents: true, checkoutId: true },
  });
  if (!order) return fail(404, "Order not found.");
  if (
    order.status !== "paid" ||
    order.issue ||
    order.priceCents !== 0 ||
    !isFreeGift(order.checkoutId)
  )
    return fail(409, "Only a free order can add a plan.");
  const plan = DIRECTORY_PLANS[input.data.plan];
  let productId = process.env[plan.productEnv]?.trim();
  if (input.data.plan === "starter" && !productId)
    productId = process.env.DODO_DIRECTORY_SUBMISSION_ID?.trim();
  if (!env.DODO_PAYMENTS_API_KEY || !productId)
    return fail(503, "Checkout isn’t set up yet. Please try again later.");
  try {
    const checkout = await createDodoCheckout({
      productId,
      priceCents: plan.price * 100,
      email: session.user.email,
      name: session.user.name || session.user.email,
      returnPath: `/dashboard/directories/${id}?upgraded=1`,
      cancelPath: `/dashboard/directories/${id}`,
      metadata: {
        directory_upgrade_order_id: id,
        user_id: session.user.id,
        directory_plan: input.data.plan,
      },
    });
    return NextResponse.json({ url: checkout.checkout_url });
  } catch {
    console.error("Dodo checkout for a directory upgrade did not start.");
    return fail(502, "Checkout could not be started. Try again in a moment.");
  }
}
