import { env } from "~/env";
import { LAUNCH_PLANS } from "~/config/pricing";
import { auth } from "~/lib/auth";
import { db } from "~/server/db";
import { createDodoCheckout } from "~/server/dodo";
import { createRelaunch, relaunchInput } from "~/server/relaunch";

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });

/** A maker relaunches their product: Free publishes now, Premium checks out. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return fail("Sign in to relaunch.", 401);
  const parsed = relaunchInput.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const { plan } = parsed.data;
  const planIdentifier =
    process.env["DODO_LAUNCH_" + plan.toUpperCase() + "_ID"]?.trim();
  if (
    plan !== "Free" &&
    (!planIdentifier ||
      !env.DODO_PAYMENTS_API_KEY ||
      !env.DODO_PAYMENTS_WEBHOOK_KEY)
  )
    return fail(
      "This checkout isn’t configured yet. You can still relaunch free.",
      503,
    );
  const { id } = await params;
  const user = session.user;
  const result = await createRelaunch(id, user.id, parsed.data);
  if (!result.ok) return fail(result.message, result.status);
  if (!result.paid) return Response.json({ url: "/products/" + result.id });
  try {
    const checkout = await createDodoCheckout({
      productId: planIdentifier!,
      priceCents: LAUNCH_PLANS[plan].cents,
      email: user.email,
      name: user.name || user.email,
      returnPath: "/dashboard",
      cancelPath: `/dashboard/product/${id}/relaunch`,
      metadata: { launch_id: result.id, user_id: user.id },
    });
    await db.productLaunch.update({
      where: { id: result.id },
      data: { checkoutId: checkout.session_id },
    });
    return Response.json({ url: checkout.checkout_url });
  } catch {
    // Keep the row for support, but release the website reservation.
    await db.productLaunch.update({
      where: { id: result.id },
      data: { issue: "checkout_failed" },
    });
    return fail("Checkout couldn’t start. Try again in a minute.", 502);
  }
}
