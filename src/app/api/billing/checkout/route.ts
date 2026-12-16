import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "~/env";
import { auth } from "~/lib/auth";
import { createDodoCheckout } from "~/server/dodo";
import { pricingPlans } from "~/config/pricing";

const checkoutInput = z.strictObject({
  plan: z.enum(["starter", "growth"]),
  billingInterval: z.enum(["monthly", "yearly"]).default("monthly"),
});

function checkoutError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    return checkoutError(401, "sign_in_required", "Sign in to start checkout.");
  }

  const input = checkoutInput.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return checkoutError(
      400,
      "invalid_checkout",
      "Choose a valid plan and billing interval.",
    );
  }

  const { plan, billingInterval } = input.data;
  const productId =
    process.env[
      `DODO_${plan.toUpperCase()}_${billingInterval.toUpperCase()}_PRODUCT_ID`
    ];
  if (!env.DODO_PAYMENTS_API_KEY || !productId) {
    return checkoutError(503, "not_configured", "Checkout isn't set up yet.");
  }
  const pricing = pricingPlans.find((item) => item.slug === plan)!;
  try {
    const result = await createDodoCheckout({
      productId,
      priceCents:
        (billingInterval === "yearly"
          ? pricing.yearlyPrice
          : pricing.monthlyPrice) * 100,
      interval: billingInterval === "yearly" ? "year" : "month",
      email: session.user.email,
      name: session.user.name || session.user.email,
      returnPath: "/dashboard",
      cancelPath: "/pricing",
      metadata: { user_id: session.user.id, plan },
    });
    return NextResponse.json({ url: result.checkout_url });
  } catch {
    console.error("Dodo Payments checkout did not complete.");
  }

  return checkoutError(
    502,
    "checkout_failed",
    "Checkout could not be started. Try again in a moment.",
  );
}
