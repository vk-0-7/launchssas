import { NextResponse } from "next/server";
import { env } from "~/env";
import { auth } from "~/lib/auth";
import {
  DIRECTORY_PLANS,
  FREE_DIRECTORY_DAILY_CAP,
} from "~/config/directory-service";
import { trackServerEvent } from "~/server/analytics";
import { db } from "~/server/db";
import {
  claimFreeOrder,
  createOrder,
  orderInput,
} from "~/server/directory/orders";
import { createDodoCheckout } from "~/server/dodo";
import { allow } from "~/server/rate-limit";

function fail(status: number, error: string, extra?: Record<string, string>) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** Saves a directory submission order and starts its Dodo checkout. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return fail(401, "Sign in to order a submission.");
  if (Number(request.headers.get("content-length") ?? 0) > 2_000_000)
    return fail(413, "Images are too large.");
  const input = orderInput.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return fail(
      400,
      "Check the details: a name, tagline, description (20+ characters), category and logo are needed.",
    );
  if (input.data.plan === "free") return claimFree(session.user.id, input.data);
  const plan = DIRECTORY_PLANS[input.data.plan];
  let productId = process.env[plan.productEnv]?.trim();
  if (input.data.plan === "starter" && !productId) {
    productId = process.env.DODO_DIRECTORY_SUBMISSION_ID?.trim();
  }
  if (!env.DODO_PAYMENTS_API_KEY || !productId)
    return fail(503, "Checkout isn’t set up yet. Please try again later.");

  const result = await createOrder(session.user.id, input.data);
  if (!result.ok) {
    if (result.reason === "yours")
      return fail(409, "You’ve already ordered submissions for this website.", {
        orderId: result.orderId!,
      });
    if (result.reason === "taken")
      return fail(
        409,
        "This website has already been submitted by someone else. Contact us if it’s yours.",
      );
    return fail(400, "The logo must be square. Try another image.");
  }
  try {
    const checkout = await createDodoCheckout({
      productId,
      priceCents: plan.price * 100,
      email: session.user.email,
      name: session.user.name || session.user.email,
      returnPath: `/dashboard/directories/${result.id}?paid=1`,
      cancelPath: "/directories",
      metadata: {
        directory_order_id: result.id,
        user_id: session.user.id,
        directory_plan: input.data.plan,
      },
    });
    await db.directoryOrder.update({
      where: { id: result.id },
      data: { checkoutId: checkout.session_id },
    });
    return NextResponse.json({ url: checkout.checkout_url, id: result.id });
  } catch {
    console.error("Dodo checkout for a directory order did not start.");
    return fail(502, "Checkout could not be started. Try again in a moment.");
  }
}

/** The free gift: no checkout, the order starts at once. */
async function claimFree(
  userId: string,
  input: Parameters<typeof claimFreeOrder>[1],
) {
  // One claim a minute per account, so a double click can't make two.
  if (!(await allow(`free-directories:${userId}`, 1, 60_000)))
    return fail(429, "Your free submission is already being set up.");
  if (!(await allow("free-directories", FREE_DIRECTORY_DAILY_CAP, 86_400_000)))
    return fail(
      429,
      "Today’s free submissions are all claimed. Come back tomorrow, or pick a paid plan.",
    );
  const result = await claimFreeOrder(userId, input);
  if (!result.ok) {
    if (result.reason === "had_free")
      return fail(409, "You’ve already claimed your free submission.", {
        orderId: result.orderId,
      });
    if (result.reason === "yours")
      return fail(409, "You’ve already ordered submissions for this website.", {
        orderId: result.orderId!,
      });
    if (result.reason === "taken")
      return fail(
        409,
        "This website has already been submitted by someone else. Contact us if it’s yours.",
      );
    return fail(400, "The logo must be square. Try another image.");
  }
  await trackServerEvent("Free directories claimed");
  return NextResponse.json({
    url: `/dashboard/directories/${result.id}?claimed=1`,
    id: result.id,
  });
}
